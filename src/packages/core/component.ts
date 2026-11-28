import type { BuildInstruction, OperatingSystem, } from './types.js';

export type ComponentCategory =
    | 'language'
    | 'service'
    | 'tool';

export interface ComponentContext {
    os: OperatingSystem;
}

export interface Component<T = unknown> {
    readonly name: string;

    readonly category: ComponentCategory;

    resolve(
        config: T,
        context: ComponentContext,
    ): Promise<BuildInstruction[]>;
}