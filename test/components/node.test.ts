import { describe, expect, it } from 'vitest';
import { NodeComponent } from '../../src/packages/components/languages/node.js';

const ubuntu = { os: { distribution: 'ubuntu', version: '24.04' } };

describe('NodeComponent', () => {
    it('adds the NodeSource repository for the major version and installs nodejs', async () => {
        const steps = await NodeComponent.resolve({ version: '22' }, ubuntu);

        expect(steps).toEqual([
            {
                type: 'apt-repository',
                repository: expect.objectContaining({
                    name: 'nodesource',
                    url: 'https://deb.nodesource.com/node_22.x',
                    suite: 'nodistro',
                    replaces: 'deb.nodesource.com',
                }),
            },
            { type: 'apt-install', packages: ['nodejs'] },
        ]);
    });

    it('accepts a numeric version', async () => {
        await expect(NodeComponent.resolve({ version: 20 }, ubuntu)).resolves.toBeDefined();
    });

    it('rejects a non-major version', async () => {
        await expect(NodeComponent.resolve({ version: '22.1.0' }, ubuntu)).rejects.toThrow(
            'requires a major version',
        );
    });
});
