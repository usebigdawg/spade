import { describe, expect, it } from 'vitest';
import { aptRepository } from '../../src/packages/components/shared.js';

describe('aptRepository', () => {
    it('downloads the key and writes a signed source list', () => {
        const commands = aptRepository({
            name: 'example',
            keyUrl: 'https://example.com/key.asc',
            dearmor: true,
            url: 'https://example.com/apt',
            suite: '$VERSION_CODENAME',
            components: 'main',
        }).map(i => i.command);

        expect(commands).toEqual([
            "grep -lsF -- 'https://example.com/apt' /etc/apt/sources.list.d/* | xargs -r rm -f --",
            'install -d -m 0755 /etc/apt/keyrings',
            'curl -fsSL https://example.com/key.asc | gpg --dearmor --yes -o /etc/apt/keyrings/example.gpg',
            'chmod a+r /etc/apt/keyrings/example.gpg',
            '. /etc/os-release && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/example.gpg] https://example.com/apt $VERSION_CODENAME main" > /etc/apt/sources.list.d/example.list',
        ]);
    });

    it('downloads a binary key without gpg', () => {
        const [, , download] = aptRepository({
            name: 'bin',
            keyUrl: 'https://example.com/key.gpg',
            url: 'https://example.com/apt',
            suite: 'stable',
            components: 'main',
        });

        expect(download?.command).toBe(
            'curl -fsSL https://example.com/key.gpg -o /etc/apt/keyrings/bin.gpg',
        );
    });
});
