import { createComponentRegistry } from './packages/components/index.js';
import { Builder } from './packages/core/index.js';
import { createProviderRegistry } from './packages/providers/index.js';

/** Create a builder with all built-in components and providers registered. */
export function createBuilder(env: NodeJS.ProcessEnv = process.env): Builder {
    return new Builder(createComponentRegistry(), createProviderRegistry(env));
}

// Helpers for component authors.
export {
    type AptRepository,
    aptInstall,
    aptRepository,
    enableService,
    prerequisites,
    requireUbuntu,
    root,
} from './packages/components/shared.js';
export { Builder } from './packages/core/builder.js';
export {
    type Component,
    type ComponentCategory,
    type ComponentContext,
    defineComponent,
} from './packages/core/component.js';
export { defineProvider, type Provider } from './packages/core/provider.js';
export type {
    BuildContext,
    BuildInstruction,
    BuildPlan,
    BuildResult,
    CopyInstruction,
    OperatingSystem,
    PlanComponent,
    RunInstruction,
} from './packages/core/types.js';
export { BoatProvider, type BoatProviderOptions } from './packages/providers/boat/index.js';
export { E2BProvider, type E2BProviderOptions } from './packages/providers/e2b/index.js';
export type { Specification, SpecificationInput } from './packages/schema/index.js';
