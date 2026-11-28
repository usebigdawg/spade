import { dirname, resolve } from 'node:path';
import { loadSpecification } from '../schema/index.js';
import type { Specification } from '../schema/index.js';
import type { Compiler } from './compiler.js';
import type { ProviderRegistry } from './providers.js';
import type { BuildContext, BuildResult } from './types.js';

export class Builder {
    constructor(
        private readonly compiler: Compiler,
        private readonly providers: ProviderRegistry,
    ) { }

    async build(
        specification: Specification,
        context: BuildContext,
    ): Promise<BuildResult> {
        const plan = await this.compiler.compile(specification);
        const provider = this.providers.get(plan.provider);
        return provider.build(plan, context);
    }

    async buildFromFile(path: string): Promise<BuildResult> {
        const specificationPath = resolve(path);
        const specification = await loadSpecification(specificationPath);
        return this.build(specification, {
            rootDir: dirname(specificationPath),
        });
    }
}
