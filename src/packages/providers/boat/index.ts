import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { SavedSnapshot } from '@boatdev/sdk';

import { BoatApi, Configuration, waitUntilReady } from '@boatdev/sdk';

import type { Provider } from '../../core/provider.js';
import type { BuildContext, BuildInstruction, BuildPlan, BuildResult } from '../../core/types.js';

const SANDBOX_HOME = '/home/user';

/**
 * The Boat base image ships some runtimes that come before /usr/bin on PATH. When a plan
 * installs the same component, remove the preinstalled copy so the installed version is used.
 */
const BASE_IMAGE_CONFLICTS: Record<string, string> = {
    // Node.js via nvm: ~/.nvm/versions/node/*/bin on PATH, links in /usr/local/bin.
    'language:node': [
        `rm -rf -- ${SANDBOX_HOME}/.nvm /etc/profile.d/nvm.sh`,
        'find /usr/local/bin -maxdepth 1 -lname "*/.nvm/*" -delete',
    ].join(' && '),
};

export interface BoatProviderOptions {
    apiKey: string;
    baseUrl?: string;
    /** Inject a client (for tests). Defaults to a BoatApi built from apiKey and baseUrl. */
    client?: BoatApi;
    /** Delay between snapshot status polls. Default: 2000 ms. */
    pollIntervalMs?: number;
    /** Maximum time to wait for a snapshot. Default: 600000 ms. */
    snapshotTimeoutMs?: number;
}

/** Resolve a sandbox path. Relative paths resolve against the sandbox home directory. */
export function resolveSandboxPath(path: string): string {
    return path.startsWith('/') ? path : `${SANDBOX_HOME}/${path}`;
}

/**
 * Run work, then always run cleanup. A cleanup failure is never silent: it is
 * thrown on success, and combined with the work error in an AggregateError on failure.
 */
export async function withCleanup<T>(
    work: () => Promise<T>,
    cleanup: () => Promise<void>,
    label: string,
): Promise<T> {
    let result: T;
    try {
        result = await work();
    } catch (error) {
        try {
            await cleanup();
        } catch (cleanupError) {
            throw new AggregateError(
                [error, cleanupError],
                `Operation failed and ${label} also failed`,
                {
                    cause: error,
                },
            );
        }
        throw error;
    }

    try {
        await cleanup();
    } catch (cleanupError) {
        throw new Error(`Operation succeeded but ${label} failed`, { cause: cleanupError });
    }

    return result;
}

export function escapeShell(value: string): string {
    return `'${value.replace(/'/g, "'\\''")}'`;
}

export class BoatProvider implements Provider {
    readonly name = 'boat';

    private readonly client: BoatApi;

    constructor(private readonly options: BoatProviderOptions) {
        this.client =
            options.client ??
            new BoatApi(
                new Configuration({
                    basePath: options.baseUrl ?? 'https://boat.dev/api/v1',
                    accessToken: options.apiKey,
                }),
            );
    }

    async validate(plan: BuildPlan): Promise<void> {
        if (!this.options.apiKey) {
            throw new Error('Boat API key is required');
        }

        if (plan.provider !== this.name) {
            throw new Error(`Cannot build ${plan.provider} template using Boat`);
        }

        if (plan.os.distribution !== 'ubuntu' || plan.os.version !== '24.04') {
            throw new Error('Boat currently only supports Ubuntu 24.04');
        }

        this.validateSnapshotName(plan.name);
    }

    async build(plan: BuildPlan, context: BuildContext): Promise<BuildResult> {
        const startedAt = Date.now();

        await this.validate(plan);

        const sandboxId = await this.createSandbox();

        return withCleanup(
            async () => {
                console.log(`Sandbox created: ${sandboxId}`);

                await waitUntilReady(this.client, sandboxId);

                console.log('Sandbox ready');

                await this.executeCommand(sandboxId, 'sudo -n true');

                for (const component of plan.components) {
                    const cleanup = BASE_IMAGE_CONFLICTS[`${component.category}:${component.name}`];
                    if (cleanup) {
                        console.log(`Removing preinstalled ${component.name} from base image`);
                        await this.executeCommand(
                            sandboxId,
                            `sudo -n bash -c ${escapeShell(cleanup)}`,
                        );
                    }
                }

                const total = plan.instructions.length;

                for (const [index, instruction] of plan.instructions.entries()) {
                    console.log(`[${index + 1}/${total}] Executing ${instruction.type}`);

                    if (instruction.type === 'run') {
                        console.log(instruction.command);
                    }

                    await this.executeInstruction(sandboxId, instruction, context, plan);
                }

                console.log('Build instructions completed');

                for (const test of plan.tests) {
                    console.log(`Testing: ${test.command}`);

                    await this.executeInstruction(sandboxId, test, context, plan);
                }

                console.log('Tests passed');

                const snapshot = await this.createSnapshot(sandboxId, plan.name);

                if (!snapshot.snapshotId) {
                    throw new Error('Snapshot artifact ID missing');
                }

                return {
                    id: snapshot.snapshotId,
                    name: snapshot.name,
                    provider: this.name,
                    duration: Date.now() - startedAt,
                    createdAt: snapshot.createdAt,
                };
            },
            async () => {
                await this.deleteSandbox(sandboxId);
                console.log('Sandbox deleted');
            },
            'sandbox cleanup',
        );
    }

    private async createSandbox(): Promise<string> {
        const result = await this.client.create({
            type: 'small',
            ttlSeconds: 1800,
            noEnv: true,
        });

        return result.sandbox.id;
    }

    private async deleteSandbox(sandboxId: string): Promise<void> {
        await this.client.deleteSandbox({
            sandboxId,
            xAsciiConfirmDelete: sandboxId,
        });
    }

    private async executeCommand(sandboxId: string, command: string): Promise<string> {
        const startedAt = Date.now();

        const result = await this.client.command({
            sandboxId,
            command,
            timeoutSeconds: 600,
        });

        const duration = (Date.now() - startedAt) / 1000;

        if (!('exitCode' in result)) {
            throw new Error(`Command did not complete synchronously: ${command}`);
        }

        if (!result.success || result.exitCode !== 0 || result.timedOut) {
            throw new Error(
                [
                    `Command failed: ${command}`,
                    `Exit code: ${result.exitCode}`,
                    `Timed out: ${result.timedOut}`,
                    `OOM killed: ${result.oomKilled}`,
                    `Signal: ${result.signal ?? 'none'}`,
                    `Duration: ${duration.toFixed(2)}s`,
                    '',
                    result.stdout,
                    result.stderr,
                ].join('\n'),
            );
        }

        console.log(`Command completed in ${duration.toFixed(2)}s`);

        return result.stdout ?? '';
    }

    private commandWithEnvironment(command: string, env: Record<string, string>): string {
        const entries = Object.entries(env);
        if (entries.length === 0) return command;

        const assignments = entries
            .map(([key, value]) => {
                if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
                    throw new Error(`Invalid environment variable name: ${key}`);
                }
                return `${key}=${escapeShell(value)}`;
            })
            .join(' ');
        return `env ${assignments} bash -c ${escapeShell(command)}`;
    }

    private async executeInstruction(
        sandboxId: string,
        instruction: BuildInstruction,
        context: BuildContext,
        plan: BuildPlan,
    ): Promise<void> {
        switch (instruction.type) {
            case 'run': {
                const workingDirectory = plan.workdir
                    ? resolveSandboxPath(plan.workdir)
                    : undefined;
                const script = [
                    workingDirectory ? `mkdir -p -- ${escapeShell(workingDirectory)}` : '',
                    workingDirectory ? `cd -- ${escapeShell(workingDirectory)}` : '',
                    this.commandWithEnvironment(instruction.command, plan.env),
                ]
                    .filter(Boolean)
                    .join(' && ');
                const command =
                    instruction.user === 'root'
                        ? `sudo -n env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a bash -c ${escapeShell(script)}`
                        : script;

                const output = await this.executeCommand(sandboxId, command);

                if (output.trim()) {
                    console.log(output.trim());
                }

                break;
            }

            case 'copy': {
                await this.copyFile(
                    sandboxId,
                    instruction.source,
                    instruction.destination,
                    context,
                );

                break;
            }
        }
    }

    private async copyFile(
        sandboxId: string,
        source: string,
        destination: string,
        context: BuildContext,
    ): Promise<void> {
        const sourcePath = resolve(context.rootDir, source);

        const content = await readFile(sourcePath);

        const temporaryPath = `/tmp/spade-${randomUUID()}`;

        const targetPath = resolveSandboxPath(destination);

        await withCleanup(
            async () => {
                await this.client.writeFile({
                    sandboxId,
                    fileWriteRequest: {
                        path: temporaryPath,
                        content: content.toString('base64'),
                        encoding: 'base64',
                    },
                });

                const target = escapeShell(targetPath);
                const temporary = escapeShell(temporaryPath);

                await this.executeCommand(
                    sandboxId,
                    `mkdir -p "$(dirname -- ${target})" && cp -- ${temporary} ${target}`,
                );
            },
            async () => {
                await this.executeCommand(sandboxId, `rm -f -- ${escapeShell(temporaryPath)}`);
            },
            'temporary-file cleanup',
        );
    }

    private validateSnapshotName(name: string): void {
        const reserved = new Set([
            'latest',
            'tree',
            'pull',
            'rm',
            'save',
            'current',
            'self',
            'new',
        ]);

        if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(name)) {
            throw new Error(`Invalid Boat snapshot name: ${name}`);
        }

        if (reserved.has(name)) {
            throw new Error(`Reserved Boat snapshot name: ${name}`);
        }
    }

    private async createSnapshot(sandboxId: string, name: string): Promise<SavedSnapshot> {
        console.log(`Creating snapshot: ${name}`);

        const result = await this.client.saveSavedSnapshot({
            savedSnapshotSaveRequest: {
                sandboxId,
                name,
            },
        });

        if (!result.ok) {
            throw new Error(`Failed to create snapshot: ${name}`);
        }

        const snapshot = await this.waitForSnapshot(name, sandboxId);

        console.log(`Snapshot ready: ${snapshot.snapshotId}`);

        return snapshot;
    }

    private async waitForSnapshot(name: string, sandboxId: string): Promise<SavedSnapshot> {
        const timeoutMs = this.options.snapshotTimeoutMs ?? 600_000;
        const pollIntervalMs = this.options.pollIntervalMs ?? 2000;
        const startedAt = Date.now();

        while (Date.now() - startedAt < timeoutMs) {
            const result = await this.client.getSavedSnapshot({
                name,
            });

            if (!result.ok) {
                throw new Error(`Failed to retrieve snapshot: ${name}`);
            }

            const snapshot = result.snapshot;

            if (snapshot.sourceSandboxId !== sandboxId) {
                await sleep(pollIntervalMs);
                continue;
            }

            switch (snapshot.status) {
                case 'ready':
                    if (!snapshot.snapshotId) {
                        throw new Error(`Snapshot ${name} is ready but has no artifact ID`);
                    }

                    return snapshot;

                case 'failed':
                    throw new Error(
                        `Snapshot ${name} failed: ${snapshot.error ?? 'Unknown error'}`,
                    );

                default:
                    // 'saving' or any status this SDK version does not know.
                    await sleep(pollIntervalMs);
                    break;
            }
        }

        throw new Error(`Timed out waiting for snapshot: ${name}`);
    }
}
