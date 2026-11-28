import type { Component, ComponentCategory } from './component.js';

export class ComponentRegistry {
    private readonly components = new Map<string, Component>();

    register(component: Component): void {
        const key = this.key(component.category, component.name);

        if (this.components.has(key)) {
            throw new Error(`Component already registered: ${key}`);
        }

        this.components.set(key, component);
    }

    get(category: ComponentCategory, name: string): Component {
        const key = this.key(category, name);
        const component = this.components.get(key);

        if (!component) {
            throw new Error(`Unknown component: ${key}`);
        }

        return component;
    }

    has(category: ComponentCategory, name: string): boolean {
        return this.components.has(this.key(category, name));
    }

    list(category?: ComponentCategory): Component[] {
        const components = Array.from(this.components.values());

        return category
            ? components.filter(component => component.category === category)
            : components;
    }

    private key(category: ComponentCategory, name: string): string {
        return `${category}:${name}`;
    }
}
