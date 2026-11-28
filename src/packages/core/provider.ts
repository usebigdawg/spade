import type { BuildContext, BuildPlan, BuildResult, } from './types.js';

export interface Provider {
    readonly name: string;

    validate(plan: BuildPlan): Promise<void>;

    build(
        plan: BuildPlan,
        context: BuildContext,
    ): Promise<BuildResult>;
}