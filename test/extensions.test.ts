import { describe, expect, it, vi } from 'vitest';
import type { BuildContext, BuildPlan } from '../src/index.js';
import { createBuilder, defineComponent, defineProvider, root } from '../src/index.js';

const custom = defineComponent<{ version?: string }>({
    name: 'just',
    category: 'tool',
    // Sync resolve is allowed.
    resolve: config => [root(`install-just ${config.version ?? 'latest'}`)],
});

function fakeProvider() {
    return defineProvider({
        name: 'fake',
        validate: vi.fn(async () => {}),
        build: vi.fn(async (plan: BuildPlan, _context: BuildContext) => ({
            id: 'id-1',
            name: plan.name,
            provider: 'fake',
            duration: 0,
            createdAt: new Date(0),
        })),
    });
}

describe('extending the builder', () => {
    it('builds with a custom component and a custom provider', async () => {
        const provider = fakeProvider();
        const builder = createBuilder({}).registerComponent(custom).registerProvider(provider);

        const result = await builder.build({
            version: 1,
            name: 'dev',
            provider: 'fake',
            tools: { gh: {}, just: { version: '1.36.0' } },
        });

        expect(result.id).toBe('id-1');
        const [plan, context] = provider.build.mock.calls[0] ?? [];
        expect(plan?.instructions.at(-1)).toEqual({
            type: 'run',
            command: 'install-just 1.36.0',
            user: 'root',
        });
        expect(
            plan?.instructions.some(i => i.type === 'run' && i.command === 'apt-get install -y gh'),
        ).toBe(true);
        expect(context).toEqual({ rootDir: process.cwd() });
    });

    it('plan() validates a plain object and applies defaults', async () => {
        const builder = createBuilder({}).registerComponent(custom);

        const plan = await builder.plan({
            version: 1,
            name: 'dev',
            provider: 'any',
            tools: { just: null },
        });

        expect(plan.env).toEqual({});
        expect(plan.instructions).toEqual([
            { type: 'run', command: 'install-just latest', user: 'root' },
        ]);
        await expect(builder.plan({ version: 1, name: 'dev' } as never)).rejects.toThrow();
    });

    it('rejects a component or provider that is already registered', () => {
        const builder = createBuilder({});

        expect(() => builder.registerComponent({ ...custom, name: 'gh' })).toThrow(
            'Component already registered: tool:gh',
        );
        expect(() => builder.registerProvider({ ...fakeProvider(), name: 'boat' })).toThrow(
            'Provider already registered: boat',
        );
    });
});
