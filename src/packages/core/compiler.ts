import type { Specification } from '../schema/index.js';
import type { ComponentRegistry } from './registry.js';

import type { BuildPlan, BuildInstruction, OperatingSystem } from './types.js';

import type { ComponentContext } from './component.js';

export class Compiler {
    constructor(
        private readonly registry: ComponentRegistry,
    ) { }

    async compile(spec: Specification): Promise<BuildPlan> {
        const os: OperatingSystem = spec.os ?? {
            distribution: 'ubuntu',
            version: '24.04',
        };

        const context: ComponentContext = { os };

        const instructions: BuildInstruction[] = [];

        // System packages
        instructions.push(
            ...this.resolvePackages(spec.packages, os),
        );

        // Languages
        for (const [name, config] of Object.entries(spec.languages)) {
            const component = this.registry.get('language', name);

            instructions.push(
                ...await component.resolve(config, context),
            );
        }

        // Services
        for (const [name, config] of Object.entries(spec.services)) {
            const component = this.registry.get('service', name);

            instructions.push(
                ...await component.resolve(config, context),
            );
        }

        // Tools
        for (const name of spec.tools) {
            const component = this.registry.get('tool', name);

            instructions.push(
                ...await component.resolve({}, context),
            );
        }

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
            instructions,
            tests: spec.test.map(step => ({
                type: 'run',
                command: step.run,
            })),
        };
    }

    private resolvePackages(packages: string[], os: OperatingSystem): BuildInstruction[] {
        if (packages.length === 0) {
            return [];
        }

        if (os.distribution !== 'ubuntu') {
            throw new Error(
                `Unsupported package manager for ${os.distribution}`,
            );
        }

        for (const name of packages) {
            if (!/^[a-z0-9][a-z0-9+.-]*$/.test(name)) {
                throw new Error(`Invalid package name: ${name}`);
            }
        }

        return [
            {
                type: 'run',
                command: 'apt-get update',
                user: 'root'
            },
            {
                type: 'run',
                command: `apt-get install -y ${packages.join(' ')}`,
                user: 'root'
            },
        ];
    }
}