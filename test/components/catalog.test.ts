import { describe, expect, it } from 'vitest';
import { createComponentRegistry } from '../../src/packages/components/index.js';
import type { ComponentCategory } from '../../src/packages/core/index.js';
import { lowerAptSteps } from '../../src/packages/core/index.js';

const registry = createComponentRegistry();
const ubuntu = { os: { distribution: 'ubuntu', version: '24.04' } };
const alpine = { os: { distribution: 'alpine', version: '3.20' } };

async function commands(category: ComponentCategory, name: string, config: unknown = {}) {
    const instructions = lowerAptSteps(await registry.get(category, name).resolve(config, ubuntu));
    expect(instructions.every(i => i.type === 'run' && i.user === 'root')).toBe(true);
    return instructions.map(i => (i.type === 'run' ? i.command : ''));
}

const minimalConfig: Record<string, unknown> = { node: { version: 22 }, postgres: { version: 17 } };

describe('all components', () => {
    for (const component of registry.list()) {
        const config = minimalConfig[component.name] ?? {};

        it(`${component.category}:${component.name} rejects a non-Ubuntu OS`, async () => {
            await expect(component.resolve(config, alpine)).rejects.toThrow(
                'does not support alpine',
            );
        });

        it(`${component.category}:${component.name} rejects unknown config keys`, async () => {
            await expect(
                component.resolve({ ...(config as object), unknown: 1 }, ubuntu),
            ).rejects.toThrow();
        });
    }
});

describe('services', () => {
    it('postgres installs the major version from PGDG and enables it', async () => {
        const result = await commands('service', 'postgres', { version: 17 });

        expect(result).toContain('apt-get install -y postgresql-17');
        expect(result.some(c => c.includes('apt.postgresql.org'))).toBe(true);
        expect(result.at(-1)).toBe('systemctl enable postgresql');
    });

    it('postgres requires a major version', async () => {
        await expect(commands('service', 'postgres', {})).rejects.toThrow();
        await expect(commands('service', 'postgres', { version: '17.2' })).rejects.toThrow(
            'requires a major version',
        );
    });

    it('redis installs from packages.redis.io and enables redis-server', async () => {
        const result = await commands('service', 'redis');

        expect(result.some(c => c.includes('https://packages.redis.io/deb'))).toBe(true);
        expect(result).toContain('apt-get install -y redis');
        expect(result.at(-1)).toBe('systemctl enable redis-server');
    });

    it('mysql installs mysql-server and enables it', async () => {
        expect(await commands('service', 'mysql')).toEqual([
            'apt-get update',
            'apt-get install -y mysql-server',
            'systemctl enable mysql',
        ]);
    });
});

describe('tools', () => {
    it('docker installs engine and plugins, and adds the default user to the group', async () => {
        const result = await commands('tool', 'docker');

        expect(result).toContain(
            'apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin',
        );
        expect(result).toContain('systemctl enable docker');
        expect(result.at(-1)).toContain('usermod -aG docker "$SUDO_USER"');
    });

    it('gh installs from cli.github.com', async () => {
        const result = await commands('tool', 'gh');

        expect(result.some(c => c.includes('https://cli.github.com/packages stable main'))).toBe(
            true,
        );
        expect(result.at(-1)).toBe('apt-get install -y gh');
    });

    it('uv installs to /usr/local/bin, latest or pinned', async () => {
        expect((await commands('tool', 'uv')).at(-1)).toBe(
            'curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/usr/local/bin UV_NO_MODIFY_PATH=1 sh',
        );
        expect((await commands('tool', 'uv', { version: '0.9.0' })).at(-1)).toContain(
            'https://astral.sh/uv/0.9.0/install.sh',
        );
        await expect(commands('tool', 'uv', { version: '0.9' })).rejects.toThrow('x.y.z');
    });

    it('bun installs to /usr/local, latest or pinned', async () => {
        expect((await commands('tool', 'bun')).at(-1)).toBe(
            'curl -fsSL https://bun.sh/install | env BUN_INSTALL=/usr/local bash',
        );
        expect((await commands('tool', 'bun', { version: '1.3.0' })).at(-1)).toBe(
            'curl -fsSL https://bun.sh/install | env BUN_INSTALL=/usr/local bash -s bun-v1.3.0',
        );
        await expect(commands('tool', 'bun', { version: 'latest' })).rejects.toThrow('x.y.z');
    });
});
