import { CommandExitError, Sandbox } from 'e2b';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBuilder } from '../../src/index.js';

const spec = {
    version: 1,
    name: 'dev',
    provider: 'e2b',
    os: { distribution: 'debian', version: '12' },
} as const;

function mockSandbox() {
    const run = vi.fn().mockResolvedValue({ stdout: '' });
    run.mockResolvedValueOnce({ stdout: 'debian 12' });
    const createSnapshot = vi.fn().mockResolvedValue({ snapshotId: 'team/dev:default' });
    const kill = vi.fn().mockResolvedValue(true);
    const create = vi.spyOn(Sandbox, 'create').mockResolvedValue({
        sandboxId: 'sbx-1',
        commands: { run },
        createSnapshot,
        kill,
    } as unknown as Sandbox);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    return { run, createSnapshot, kill, create };
}

afterEach(() => vi.restoreAllMocks());

describe('E2B provider', () => {
    it('builds on a self-hosted endpoint and returns the named snapshot ID', async () => {
        const { run, create, createSnapshot, kill } = mockSandbox();
        const builder = createBuilder({
            E2B_API_KEY: 'key',
            E2B_API_URL: 'https://api.example.com',
            E2B_SANDBOX_URL: 'https://sandbox.example.com',
            E2B_TEMPLATE: 'debian-base',
            CF_ACCESS_CLIENT_ID: 'id',
            CF_ACCESS_CLIENT_SECRET: 'secret',
        });
        const result = await builder.build({
            ...spec,
            packages: ['git'],
            workdir: 'app dir',
            env: { VALUE: "it's ready" },
            test: [{ run: 'git --version' }],
        });

        expect(create).toHaveBeenCalledWith(
            'debian-base',
            expect.objectContaining({
                apiKey: 'key',
                apiUrl: 'https://api.example.com',
                sandboxUrl: 'https://sandbox.example.com',
                apiHeaders: {
                    'CF-Access-Client-Id': 'id',
                    'CF-Access-Client-Secret': 'secret',
                },
            }),
        );
        expect(run).toHaveBeenNthCalledWith(
            2,
            "mkdir -p -- '/home/user/app dir'",
            expect.anything(),
        );
        expect(run).toHaveBeenNthCalledWith(
            4,
            expect.stringMatching(/^sudo -n .* bash -c 'apt-get install -y git'$/),
            expect.objectContaining({
                cwd: '/home/user/app dir',
                envs: expect.objectContaining({ DEBIAN_FRONTEND: 'noninteractive' }),
            }),
        );
        expect(run).toHaveBeenLastCalledWith(
            'git --version',
            expect.objectContaining({ cwd: '/home/user/app dir', envs: { VALUE: "it's ready" } }),
        );
        expect(createSnapshot).toHaveBeenCalledWith({ name: 'dev', mode: 'full' });
        expect(run).toHaveBeenCalledBefore(createSnapshot);
        expect(createSnapshot).toHaveBeenCalledBefore(kill);
        expect(result).toMatchObject({ id: 'team/dev:default', name: 'dev', provider: 'e2b' });
    });

    it('reports a failed test with its output and deletes the sandbox without taking a snapshot', async () => {
        const { run, createSnapshot, kill } = mockSandbox();
        run.mockRejectedValueOnce(
            new CommandExitError({ exitCode: 1, stdout: '', stderr: 'failure' }),
        );

        await expect(
            createBuilder({ E2B_API_KEY: 'key' }).build({ ...spec, test: [{ run: 'false' }] }),
        ).rejects.toThrow(/Command failed: false\nExit code: 1\nfailure/);
        expect(createSnapshot).not.toHaveBeenCalled();
        expect(kill).toHaveBeenCalledOnce();
    });

    it('deletes the sandbox if its OS does not match the spec', async () => {
        const { createSnapshot, kill } = mockSandbox();
        await expect(
            createBuilder({ E2B_API_KEY: 'key' }).build({
                ...spec,
                os: { distribution: 'ubuntu', version: '24.04' },
            }),
        ).rejects.toThrow('E2B template base runs debian 12; spec requires ubuntu 24.04');
        expect(createSnapshot).not.toHaveBeenCalled();
        expect(kill).toHaveBeenCalledOnce();
    });

    it('requires an explicit API URL before sending a Cloudflare Access service token', async () => {
        const { create } = mockSandbox();
        await expect(
            createBuilder({
                E2B_API_KEY: 'key',
                CF_ACCESS_CLIENT_ID: 'id',
                CF_ACCESS_CLIENT_SECRET: 'secret',
            }).build(spec),
        ).rejects.toThrow('E2B_API_URL is required');
        expect(create).not.toHaveBeenCalled();
    });
});
