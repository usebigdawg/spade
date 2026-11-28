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

    it('orders instructions: packages, languages, build steps', async () => {
        const plan = await compile(
            'packages: [git]\nlanguages: { node: { version: 22 } }\nbuild:\n  - run: echo hi\n  - copy: { source: a, destination: b }\n',
        );

        expect(plan.instructions[0]).toMatchObject({ command: 'apt-get update' });
        expect(plan.instructions[1]).toMatchObject({ command: 'apt-get install -y git' });
        expect(plan.instructions.at(-3)).toMatchObject({ command: 'apt-get install -y nodejs' });
        expect(plan.instructions.at(-2)).toEqual({ type: 'run', command: 'echo hi' });
        expect(plan.instructions.at(-1)).toEqual({ type: 'copy', source: 'a', destination: 'b' });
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

    it('resolves services before tools, with their config', async () => {
        const plan = await compile('services: { postgres: { version: 17 } }\ntools: { gh: {} }\n');
        const commands = plan.instructions.map(i => (i.type === 'run' ? i.command : ''));

        expect(commands.indexOf('apt-get install -y postgresql-17')).toBeLessThan(
            commands.indexOf('apt-get install -y gh'),
        );
    });
});
