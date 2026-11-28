import { describe, expect, it } from 'vitest';
import { NodeComponent } from '../../src/packages/components/languages/node.js';

const ubuntu = { os: { distribution: 'ubuntu', version: '24.04' } };

describe('NodeComponent', () => {
    it('installs the NodeSource setup script for the major version', async () => {
        const instructions = await NodeComponent.resolve({ version: '22' }, ubuntu);

        expect(instructions).toContainEqual({
            type: 'run',
            command: 'curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh',
            user: 'root',
        });
        expect(instructions.every(i => i.type === 'run' && i.user === 'root')).toBe(true);
    });

    it('accepts a numeric version', async () => {
        await expect(NodeComponent.resolve({ version: 20 }, ubuntu)).resolves.toBeDefined();
    });

    it('rejects a non-major version', async () => {
        await expect(NodeComponent.resolve({ version: '22.1.0' }, ubuntu)).rejects.toThrow(
            'requires a major version',
        );
    });

    it('rejects a non-Ubuntu OS', async () => {
        await expect(
            NodeComponent.resolve(
                { version: '22' },
                { os: { distribution: 'alpine', version: '3' } },
            ),
        ).rejects.toThrow('does not support alpine');
    });

    it('rejects unknown config keys', async () => {
        await expect(NodeComponent.resolve({ version: '22', foo: 1 }, ubuntu)).rejects.toThrow();
    });
});
