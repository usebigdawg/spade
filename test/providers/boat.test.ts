import type { BoatApi } from '@boatdev/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuildPlan } from '../../src/packages/core/index.js';
import {
    BoatProvider,
    escapeShell,
    resolveSandboxPath,
} from '../../src/packages/providers/boat/index.js';

const fixtures = new URL('../fixtures/', import.meta.url).pathname;

function okCommand(stdout = '') {
    return { success: true, exitCode: 0, timedOut: false, stdout, stderr: '' };
}

function snapshot(status: string, overrides: Record<string, unknown> = {}) {
    return {
        ok: true,
        snapshot: {
            name: 'dev',
            status,
            sourceSandboxId: 'sbx-1',
            snapshotId: status === 'ready' ? 'snap-1' : undefined,
            createdAt: new Date('2026-01-01'),
            ...overrides,
        },
    };
}

function createClient() {
    return {
        create: vi.fn().mockResolvedValue({ sandbox: { id: 'sbx-1' } }),
        get: vi.fn().mockResolvedValue({ sandbox: { id: 'sbx-1', state: 'ready' } }),
        command: vi.fn().mockResolvedValue(okCommand()),
        writeFile: vi.fn().mockResolvedValue({}),
        deleteSandbox: vi.fn().mockResolvedValue({}),
        saveSavedSnapshot: vi.fn().mockResolvedValue({ ok: true }),
        getSavedSnapshot: vi.fn().mockResolvedValue(snapshot('ready')),
    };
}

function plan(overrides: Partial<BuildPlan> = {}): BuildPlan {
    return {
        name: 'dev',
        provider: 'boat',
        os: { distribution: 'ubuntu', version: '24.04' },
        env: {},
        components: [],
        instructions: [],
        tests: [],
        ...overrides,
    };
}

describe('helpers', () => {
    it('escapeShell quotes single quotes', () => {
        expect(escapeShell("it's")).toBe(`'it'\\''s'`);
    });

    it('resolveSandboxPath resolves relative paths against /home/user', () => {
        expect(resolveSandboxPath('app')).toBe('/home/user/app');
        expect(resolveSandboxPath('/opt/app')).toBe('/opt/app');
    });
});

describe('BoatProvider', () => {
    let client: ReturnType<typeof createClient>;
    let provider: BoatProvider;

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        client = createClient();
        provider = new BoatProvider({
            apiKey: 'key',
            client: client as unknown as BoatApi,
            pollIntervalMs: 0,
        });
    });

    const commands = () => client.command.mock.calls.map(([args]) => args.command as string);

    describe('validate', () => {
        it('requires an API key', async () => {
            const noKey = new BoatProvider({ apiKey: '', client: client as unknown as BoatApi });
            await expect(noKey.validate(plan())).rejects.toThrow('API key is required');
        });

        it('rejects other providers, other OSes and bad snapshot names', async () => {
            await expect(provider.validate(plan({ provider: 'e2b' }))).rejects.toThrow();
            await expect(
                provider.validate(plan({ os: { distribution: 'ubuntu', version: '22.04' } })),
            ).rejects.toThrow('Ubuntu 24.04');
            await expect(provider.validate(plan({ name: 'Bad_Name' }))).rejects.toThrow(
                'Invalid Boat snapshot name',
            );
            await expect(provider.validate(plan({ name: 'latest' }))).rejects.toThrow(
                'Reserved Boat snapshot name',
            );
        });
    });

    it('runs instructions, tests, snapshots and deletes the sandbox', async () => {
        const result = await provider.build(
            plan({
                instructions: [{ type: 'run', command: 'apt-get update', user: 'root' }],
                tests: [{ type: 'run', command: 'node --version' }],
            }),
            { rootDir: fixtures },
        );

        expect(result).toMatchObject({ id: 'snap-1', name: 'dev', provider: 'boat' });
        expect(commands()).toEqual([
            'sudo -n true',
            `sudo -n env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a bash -c 'apt-get update'`,
            'node --version',
        ]);
        expect(client.deleteSandbox).toHaveBeenCalledWith({
            sandboxId: 'sbx-1',
            xAsciiConfirmDelete: 'sbx-1',
        });
    });

    it('removes the preinstalled nvm Node.js when the plan installs node', async () => {
        await provider.build(plan({ components: [{ category: 'language', name: 'node' }] }), {
            rootDir: fixtures,
        });

        expect(commands()[1]).toBe(
            `sudo -n bash -c 'rm -rf -- /home/user/.nvm /etc/profile.d/nvm.sh && find /usr/local/bin -maxdepth 1 -lname "*/.nvm/*" -delete'`,
        );
    });

    it('keeps the base image when no component conflicts', async () => {
        await provider.build(plan({ components: [{ category: 'tool', name: 'gh' }] }), {
            rootDir: fixtures,
        });

        expect(commands().some(c => c.includes('.nvm'))).toBe(false);
    });

    it('applies workdir and env to run instructions', async () => {
        await provider.build(
            plan({
                workdir: 'app',
                env: { FOO: "a'b" },
                instructions: [{ type: 'run', command: 'pwd' }],
            }),
            { rootDir: fixtures },
        );

        expect(commands()[1]).toBe(
            `mkdir -p -- '/home/user/app' && cd -- '/home/user/app' && env FOO='a'\\''b' bash -c 'pwd'`,
        );
    });

    it('rejects invalid env variable names', async () => {
        await expect(
            provider.build(
                plan({ env: { 'BAD-NAME': 'x' }, instructions: [{ type: 'run', command: 'ls' }] }),
                { rootDir: fixtures },
            ),
        ).rejects.toThrow('Invalid environment variable name');
        expect(client.deleteSandbox).toHaveBeenCalled();
    });

    it('copies files through a temporary path and removes it', async () => {
        await provider.build(
            plan({
                instructions: [{ type: 'copy', source: 'file.txt', destination: 'out.json' }],
            }),
            { rootDir: fixtures },
        );

        const write = client.writeFile.mock.calls[0]?.[0];
        const temporary = write.fileWriteRequest.path as string;
        expect(temporary).toMatch(/^\/tmp\/spade-/);
        expect(Buffer.from(write.fileWriteRequest.content, 'base64').toString()).toBe(
            'fixture-content\n',
        );
        expect(commands()).toContain(
            `mkdir -p "$(dirname -- '/home/user/out.json')" && cp -- '${temporary}' '/home/user/out.json'`,
        );
        expect(commands()).toContain(`rm -f -- '${temporary}'`);
    });

    it('reports command failure and still deletes the sandbox', async () => {
        client.command
            .mockResolvedValueOnce(okCommand())
            .mockResolvedValueOnce({ ...okCommand(), success: false, exitCode: 2, stderr: 'boom' });

        await expect(
            provider.build(plan({ instructions: [{ type: 'run', command: 'false' }] }), {
                rootDir: fixtures,
            }),
        ).rejects.toThrow(/Command failed: false[\s\S]*Exit code: 2[\s\S]*boom/);
        expect(client.deleteSandbox).toHaveBeenCalled();
        expect(client.saveSavedSnapshot).not.toHaveBeenCalled();
    });

    it('raises an AggregateError when build and cleanup both fail', async () => {
        client.command.mockRejectedValueOnce(new Error('network'));
        client.deleteSandbox.mockRejectedValueOnce(new Error('cleanup'));

        await expect(provider.build(plan(), { rootDir: fixtures })).rejects.toBeInstanceOf(
            AggregateError,
        );
    });

    it('waits while the snapshot is saving or from an older sandbox', async () => {
        client.getSavedSnapshot
            .mockResolvedValueOnce(snapshot('ready', { sourceSandboxId: 'old' }))
            .mockResolvedValueOnce(snapshot('saving'))
            .mockResolvedValueOnce(snapshot('ready'));

        await expect(provider.build(plan(), { rootDir: fixtures })).resolves.toMatchObject({
            id: 'snap-1',
        });
        expect(client.getSavedSnapshot).toHaveBeenCalledTimes(3);
    });

    it('sleeps between polls on an unknown snapshot status', async () => {
        vi.useFakeTimers();
        try {
            const slow = new BoatProvider({
                apiKey: 'key',
                client: client as unknown as BoatApi,
                pollIntervalMs: 1000,
            });
            client.getSavedSnapshot
                .mockResolvedValueOnce(snapshot('queued'))
                .mockResolvedValueOnce(snapshot('ready'));

            const build = slow.build(plan(), { rootDir: fixtures });
            await vi.advanceTimersByTimeAsync(999);
            expect(client.getSavedSnapshot).toHaveBeenCalledTimes(1);
            await vi.advanceTimersByTimeAsync(1);
            await expect(build).resolves.toMatchObject({ id: 'snap-1' });
            expect(client.getSavedSnapshot).toHaveBeenCalledTimes(2);
        } finally {
            vi.useRealTimers();
        }
    });

    it('fails when the snapshot fails', async () => {
        client.getSavedSnapshot.mockResolvedValueOnce(snapshot('failed', { error: 'disk full' }));

        await expect(provider.build(plan(), { rootDir: fixtures })).rejects.toThrow(
            'Snapshot dev failed: disk full',
        );
    });
});
