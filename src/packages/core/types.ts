export interface RunInstruction {
    type: 'run';
    command: string;
    user?: 'root' | 'default';
}

export interface CopyInstruction {
    type: 'copy';
    source: string;
    destination: string;
}

export type BuildInstruction = RunInstruction | CopyInstruction;

export interface OperatingSystem {
    distribution: string;
    version: string;
}

export interface PlanComponent {
    category: 'language' | 'service' | 'tool';
    name: string;
}

export interface BuildPlan {
    name: string;
    provider: string;
    os: OperatingSystem;
    env: Record<string, string>;
    workdir?: string;
    /** The components in the spec. Providers use this to prepare their base image. */
    components: PlanComponent[];
    instructions: BuildInstruction[];
    tests: RunInstruction[];
}

export interface BuildResult {
    id: string;
    name: string;
    provider: string;
    duration: number;
    createdAt: Date;
}

export interface BuildContext {
    rootDir: string;
}
