import type { Specification } from '../schema/index.js';
import { type ComponentStep, lowerAptSteps } from './apt.js';
import type { ComponentContext } from './component.js';
import type { ComponentRegistry } from './registry.js';
import type { BuildPlan, OperatingSystem, PlanComponent } from './types.js';

export class Compiler {
    constructor(private readonly registry: ComponentRegistry) {}

    async compile(spec: Specification): Promise<BuildPlan> {
        const os: OperatingSystem = spec.os ?? {
            distribution: 'ubuntu',
            version: '24.04',
        };

        const context: ComponentContext = { os };

        const steps: ComponentStep[] = [];
        const planComponents: PlanComponent[] = [];

        if (spec.packages.length > 0) {
            if (os.distribution !== 'ubuntu' && os.distribution !== 'debian') {
                throw new Error(`Unsupported package manager for ${os.distribution}`);
            }
            steps.push({ type: 'apt-install', packages: spec.packages });
        }

        const components = [
            ['language', spec.languages],
            ['service', spec.services],
            ['tool', spec.tools],
        ] as const;

        for (const [category, entries] of components) {
            for (const [name, config] of Object.entries(entries)) {
                const component = this.registry.get(category, name);
                planComponents.push({ category, name });

                steps.push(...(await component.resolve(config, context)));
            }
        }

        // Apt steps are merged and run first. Other component steps keep their order.
        const instructions = lowerAptSteps(steps);

        // Custom build steps
        for (const step of spec.build) {
            if ('run' in step) {
                instructions.push({
                    type: 'run',
                    command: step.run,
                });
            }

            if ('copy' in step) {
                instructions.push({
                    type: 'copy',
                    source: step.copy.source,
                    destination: step.copy.destination,
                });
            }
        }

        return {
            name: spec.name,
            provider: spec.provider,
            os,
            env: spec.env,
            workdir: spec.workdir,
            components: planComponents,
            instructions,
            tests: spec.test.map(step => ({
                type: 'run',
                command: step.run,
            })),
        };
    }
}
