import { describe, expect, it } from 'vitest';
import type { Component, Provider } from '../src/packages/core/index.js';
import { ComponentRegistry, ProviderRegistry } from '../src/packages/core/index.js';

const component = (name: string, category: Component['category']): Component => ({
    name,
    category,
    resolve: async () => [],
});

describe('ComponentRegistry', () => {
    it('keys components by category and name', () => {
        const registry = new ComponentRegistry();
        registry.register(component('redis', 'service'));
        registry.register(component('redis', 'tool'));

        expect(registry.has('service', 'redis')).toBe(true);
        expect(registry.has('language', 'redis')).toBe(false);
        expect(registry.list('tool')).toHaveLength(1);
        expect(registry.list()).toHaveLength(2);
    });

    it('rejects duplicate registration', () => {
        const registry = new ComponentRegistry();
        registry.register(component('node', 'language'));

        expect(() => registry.register(component('node', 'language'))).toThrow(
            'Component already registered: language:node',
        );
    });
});

describe('ProviderRegistry', () => {
    const provider = { name: 'fake' } as Provider;

    it('returns registered providers', () => {
        const registry = new ProviderRegistry();
        registry.register(provider);

        expect(registry.get('fake')).toBe(provider);
        expect(registry.list()).toEqual([provider]);
    });

    it('throws on unknown and duplicate providers', () => {
        const registry = new ProviderRegistry();
        registry.register(provider);

        expect(() => registry.get('nope')).toThrow('Unknown provider: nope');
        expect(() => registry.register(provider)).toThrow('Provider already registered: fake');
    });
});
