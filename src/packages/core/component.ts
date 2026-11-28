import type { ComponentStep } from './apt.js';
import type { OperatingSystem } from './types.js';

export type ComponentCategory = 'language' | 'service' | 'tool';

export interface ComponentContext {
    os: OperatingSystem;
}

export interface Component<T = unknown> {
    readonly name: string;

    readonly category: ComponentCategory;

    /**
     * Return the steps that install this component. `config` is the value of the component's
     * key in the specification (`{}` when empty). Validate it here.
     */
    resolve(config: T, context: ComponentContext): ComponentStep[] | Promise<ComponentStep[]>;
}

/** Identity function that gives type inference to component definitions. */
export function defineComponent<T = unknown>(component: Component<T>): Component<T> {
    return component;
}
