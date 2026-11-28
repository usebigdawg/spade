import { describe, expect, it } from 'vitest';
import { createComponentRegistry } from '../src/packages/components/index.js';
import { Compiler } from '../src/packages/core/index.js';
import { parseSpecification } from '../src/packages/schema/index.js';

const compiler = new Compiler(createComponentRegistry());

function compile(yaml: string) {
    return compiler.compile(parseSpecification(`version: 1\nname: dev\nprovider: boat\n${yaml}`));
}

describe('Compiler', () => {
    it('defaults the OS to Ubuntu 24.04', async () => {
        const plan = await compile('');

        expect(plan.os).toEqual({ distribution: 'ubuntu', version: '24.04' });
        expect(plan.instructions).toEqual([]);
    });

    it('installs packages as root with apt-get', async () => {
        const plan = await compile('packages: [git, ripgrep]\n');

        expect(plan.instructions).toEqual([
            { type: 'run', command: 'apt-get update', user: 'root' },
            { type: 'run', command: 'apt-get install -y git ripgrep', user: 'root' },
        ]);
    });

    it('rejects package names that could inject shell', async () => {
        await expect(compile('packages: ["git; rm -rf /"]\n')).rejects.toThrow(
            'Invalid package name',
        );
    });

    it('rejects packages on a non-Ubuntu OS', async () => {
        await expect(
            compile('os: { distribution: alpine, version: "3.20" }\npackages: [git]\n'),
        ).rejects.toThrow('Unsupported package manager for alpine');
    });

    it('runs merged apt steps first, then component steps, then build steps', async () => {
        const plan = await compile(
            'packages: [git]\nlanguages: { node: { version: 22 } }\nservices: { redis: }\nbuild:\n  - run: echo hi\n  - copy: { source: a, destination: b }\n',
        );
        const commands = plan.instructions.map(i => (i.type === 'run' ? i.command : 'copy'));

        expect(commands).toEqual([
            'apt-get update',
            'apt-get install -y curl ca-certificates gnupg',
            expect.stringContaining('/etc/apt/sources.list.d/nodesource.list'),
            expect.stringContaining('/etc/apt/sources.list.d/redis.list'),
            'apt-get update',
            'apt-get install -y git nodejs redis',
            'systemctl enable redis-server',
            'echo hi',
            'copy',
        ]);
    });

    it('lists the components in the plan', async () => {
        const plan = await compile('languages: { node: { version: 22 } }\ntools: { gh: }\n');

        expect(plan.components).toEqual([
            { category: 'language', name: 'node' },
            { category: 'tool', name: 'gh' },
        ]);
    });

    it('maps test steps to run instructions', async () => {
        const plan = await compile('test:\n  - run: node --version\n');

        expect(plan.tests).toEqual([{ type: 'run', command: 'node --version' }]);
    });

    it('throws on an unknown component', async () => {
        await expect(compile('languages: { cobol: {} }\n')).rejects.toThrow(
            'Unknown component: language:cobol',
        );
        await expect(compile('services: { oracle: {} }\n')).rejects.toThrow(
            'Unknown component: service:oracle',
        );
        await expect(compile('tools: { vim: {} }\n')).rejects.toThrow(
            'Unknown component: tool:vim',
        );
    });

    it('runs apt-get update twice for all built-in components together', async () => {
        const plan = await compile(
            'languages: { node: { version: 22 } }\nservices: { postgres: { version: 17 }, redis:, mysql: }\ntools: { docker:, gh:, uv:, bun: }\n',
        );
        const commands = plan.instructions.map(i => (i.type === 'run' ? i.command : ''));

        expect(commands.filter(c => c === 'apt-get update')).toHaveLength(2);
        expect(commands.filter(c => c.startsWith('apt-get install'))).toEqual([
            'apt-get install -y curl ca-certificates gnupg',
            'apt-get install -y nodejs postgresql-17 redis mysql-server docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin gh unzip',
        ]);
    });
});
