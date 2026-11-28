import { describe, expect, it, vi } from 'vitest';
import { createComponentRegistry } from '../src/packages/components/index.js';
import type { Provider } from '../src/packages/core/index.js';
import { Builder, ProviderRegistry } from '../src/packages/core/index.js';

const examples = new URL('../examples/', import.meta.url).pathname;

describe('Builder', () => {
    it('loads a specification file, compiles it and passes the plan to the provider', async () => {
        const provider: Provider = {
            name: 'boat',
            validate: vi.fn(),
            build: vi.fn().mockResolvedValue({ id: 'snap-1' }),
        };
        const providers = new ProviderRegistry();
        providers.register(provider);

        const builder = new Builder(createComponentRegistry(), providers);
        const result = await builder.buildFromFile(`${examples}template.yml`);

        expect(result).toEqual({ id: 'snap-1' });

        const [plan, context] = vi.mocked(provider.build).mock.calls[0] ?? [];
        expect(context).toEqual({ rootDir: examples.replace(/\/$/, '') });
        expect(plan).toMatchObject({
            name: 'development',
            provider: 'boat',
            workdir: '/home/user/app',
            env: { SPADE_TEST_VALUE: 'boat-env-ok' },
        });
        expect(plan?.instructions.at(-1)).toEqual({
            type: 'copy',
            source: './example.json',
            destination: '/home/user/example.json',
        });
    });
});
