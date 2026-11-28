import type { BuildContext, BuildPlan, BuildResult } from './types.js';

export interface Provider {
    readonly name: string;

    /** Reject plans this provider cannot build, before it creates any resources. */
    validate(plan: BuildPlan): Promise<void>;

    /** Run the plan instructions and tests, save the snapshot, and clean up. */
    build(plan: BuildPlan, context: BuildContext): Promise<BuildResult>;
}

/** Identity function that gives type inference to provider definitions. */
export function defineProvider<T extends Provider>(provider: T): T {
    return provider;
}
