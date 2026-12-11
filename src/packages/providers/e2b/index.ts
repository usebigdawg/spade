import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { CommandExitError, type CommandStartOpts, Sandbox } from 'e2b';
import type { Provider } from '../../core/provider.js';
import type { BuildContext, BuildPlan, BuildResult, RunInstruction } from '../../core/types.js';
import { escapeShell, resolveSandboxPath, withCleanup } from '../shared.js';

export interface E2BProviderOptions {
    apiKey: string;
    apiUrl?: string;
    sandboxUrl?: string;
    /** Base template ID or alias. Defaults to 'base'. */
    template?: string;
    accessClientId?: string;
    accessClientSecret?: string;
}

export class E2BProvider implements Provider {
    readonly name = 'e2b';

    constructor(private readonly options: E2BProviderOptions) {}

    async validate(plan: BuildPlan): Promise<void> {
        if (!this.options.apiKey.trim()) {
            throw new Error('E2B API key is required');
        }
        if (plan.provider !== this.name) {
            throw new Error(`Cannot build ${plan.provider} template using E2B`);
        }
        const { accessClientId, accessClientSecret, apiUrl } = this.options;
        if (Boolean(accessClientId) !== Boolean(accessClientSecret)) {
            throw new Error('E2B requires both Cloudflare Access service token values');
        }
        if (accessClientId && !apiUrl) {
            throw new Error('E2B_API_URL is required when using a Cloudflare Access service token');
        }
        if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(plan.name)) {
            throw new Error(`Invalid E2B snapshot name: ${plan.name}`);
        }
        for (const key of Object.keys(plan.env)) {
            if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
                throw new Error(`Invalid environment variable name: ${key}`);
            }
        }
    }

    async build(plan: BuildPlan, context: BuildContext): Promise<BuildResult> {
        const startedAt = Date.now();
        await this.validate(plan);

        const { apiKey, apiUrl, sandboxUrl, accessClientId, accessClientSecret } = this.options;
        const template = this.options.template || 'base';
        const sandbox = await Sandbox.create(template, {
            apiKey,
            apiUrl,
            sandboxUrl,
            apiHeaders:
                accessClientId && accessClientSecret
                    ? {
                          'CF-Access-Client-Id': accessClientId,
                          'CF-Access-Client-Secret': accessClientSecret,
                      }
                    : undefined,
            timeoutMs: 1_800_000,
            requestTimeoutMs: 120_000,
        });

        return withCleanup(
            async () => {
                console.log(`Sandbox created: ${sandbox.sandboxId}`);

                const expectedOs = `${plan.os.distribution} ${plan.os.version}`;
                const actualOs = await this.run(
                    sandbox,
                    `. /etc/os-release && printf '%s %s' "$ID" "$VERSION_ID"`,
                );
                if (actualOs.trim() !== expectedOs) {
                    throw new Error(
                        `E2B template ${template} runs ${actualOs.trim()}; spec requires ${expectedOs}`,
                    );
                }

                const cwd = plan.workdir ? resolveSandboxPath(plan.workdir) : undefined;
                if (cwd) {
                    await this.run(sandbox, `mkdir -p -- ${escapeShell(cwd)}`);
                }

                for (const [index, instruction] of plan.instructions.entries()) {
                    console.log(
                        `[${index + 1}/${plan.instructions.length}] Executing ${instruction.type}`,
                    );
                    if (instruction.type === 'copy') {
                        const content = await readFile(
                            resolve(context.rootDir, instruction.source),
                        );
                        await sandbox.files.write(
                            resolveSandboxPath(instruction.destination),
                            content,
                        );
                        continue;
                    }

                    await this.runStep(sandbox, instruction, cwd, plan.env);
                }

                for (const test of plan.tests) {
                    console.log(`Testing: ${test.command}`);
                    await this.runStep(sandbox, test, cwd, plan.env);
                }

                console.log(`Creating snapshot: ${plan.name}`);
                const snapshot = await sandbox.createSnapshot({ name: plan.name, mode: 'full' });
                if (!snapshot.snapshotId) {
                    throw new Error('E2B snapshot artifact ID missing');
                }

                return {
                    id: snapshot.snapshotId,
                    name: plan.name,
                    provider: this.name,
                    duration: Date.now() - startedAt,
                    createdAt: new Date(),
                };
            },
            async () => {
                await sandbox.kill();
                console.log('Sandbox deleted');
            },
            'sandbox cleanup',
        );
    }

    private async runStep(
        sandbox: Sandbox,
        step: RunInstruction,
        cwd: string | undefined,
        env: BuildPlan['env'],
    ): Promise<void> {
        const root = step.user === 'root';
        const envs = root
            ? { DEBIAN_FRONTEND: 'noninteractive', NEEDRESTART_MODE: 'a', ...env }
            : env;
        // Some E2B guests always run SDK commands as the template user.
        const command = root
            ? `sudo -n --preserve-env=${Object.keys(envs).join(',')} bash -c ${escapeShell(step.command)}`
            : step.command;
        const output = await this.run(sandbox, command, { cwd, envs });
        if (output.trim()) console.log(output.trim());
    }

    private async run(
        sandbox: Sandbox,
        command: string,
        options?: CommandStartOpts,
    ): Promise<string> {
        try {
            const result = await sandbox.commands.run(command, { timeoutMs: 600_000, ...options });
            return result.stdout ?? '';
        } catch (error) {
            if (error instanceof CommandExitError) {
                throw new Error(
                    [
                        `Command failed: ${command}`,
                        `Exit code: ${error.exitCode}`,
                        error.stdout,
                        error.stderr,
                    ]
                        .filter(Boolean)
                        .join('\n'),
                    { cause: error },
                );
            }
            throw error;
        }
    }
}
