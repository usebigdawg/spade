import { describe, expect, it } from 'vitest';
import { aptInstall, aptRepository, enableService, root } from '../src/index.js';
import { lowerAptSteps } from '../src/packages/core/apt.js';

const repo = (name: string, url = `https://${name}.example.com/apt`) =>
    aptRepository({
        name,
        keyUrl: `https://${name}.example.com/key.asc`,
        dearmor: true,
        url,
        suite: '$VERSION_CODENAME',
        components: 'main',
    });

const commands = (steps: Parameters<typeof lowerAptSteps>[0]) =>
    lowerAptSteps(steps).map(i => (i.type === 'run' ? i.command : `copy ${i.destination}`));

describe('lowerAptSteps', () => {
    it('adds a repository in one instruction', () => {
        const [, , add] = commands([repo('example')]);

        expect(add).toBe(
            [
                "grep -lsF -- 'https://example.example.com/apt' /etc/apt/sources.list.d/* | xargs -r rm -f --",
                'install -d -m 0755 /etc/apt/keyrings',
                'curl -fsSL https://example.example.com/key.asc | gpg --dearmor --yes -o /etc/apt/keyrings/example.gpg',
                'chmod a+r /etc/apt/keyrings/example.gpg',
                '. /etc/os-release && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/example.gpg] https://example.example.com/apt $VERSION_CODENAME main" > /etc/apt/sources.list.d/example.list',
            ].join(' && '),
        );
    });

    it('downloads a binary key without gpg, and uses `replaces` to remove old sources', () => {
        const [, , add] = commands([
            aptRepository({
                name: 'bin',
                keyUrl: 'https://example.com/key.gpg',
                url: 'https://example.com/apt/v2',
                suite: 'stable',
                components: 'main',
                replaces: 'example.com/apt',
            }),
        ]);

        expect(add).toContain("grep -lsF -- 'example.com/apt' ");
        expect(add).toContain(
            'curl -fsSL https://example.com/key.gpg -o /etc/apt/keyrings/bin.gpg',
        );
    });

    it('merges repositories and installs into two apt-get updates and one install', () => {
        expect(
            commands([
                aptInstall(['git']),
                repo('a'),
                aptInstall(['curl', 'ca-certificates', 'gnupg', 'pkg-a']),
                enableService('a'),
                repo('b'),
                aptInstall(['pkg-b', 'git']),
                root('install-b'),
            ]),
        ).toEqual([
            'apt-get update',
            'apt-get install -y curl ca-certificates gnupg',
            expect.stringContaining('/etc/apt/sources.list.d/a.list'),
            expect.stringContaining('/etc/apt/sources.list.d/b.list'),
            'apt-get update',
            'apt-get install -y git pkg-a pkg-b',
            'systemctl enable a',
            'install-b',
        ]);
    });

    it('needs one apt-get update when there are no repositories', () => {
        expect(commands([aptInstall(['git']), aptInstall(['ripgrep'])])).toEqual([
            'apt-get update',
            'apt-get install -y git ripgrep',
        ]);
    });

    it('emits nothing for apt when there are no apt steps', () => {
        expect(commands([root('echo hi')])).toEqual(['echo hi']);
    });

    it('adds a repository once when two components add it', () => {
        const result = commands([repo('a'), repo('a')]);

        expect(result.filter(c => c.includes('a.list'))).toHaveLength(1);
    });

    it('rejects two different repositories with the same name', () => {
        expect(() => commands([repo('a'), repo('a', 'https://other.example.com')])).toThrow(
            'Conflicting apt repositories named a',
        );
    });

    it('rejects package names that could inject shell', () => {
        expect(() => commands([aptInstall(['git; rm -rf /'])])).toThrow('Invalid package name');
    });
});
