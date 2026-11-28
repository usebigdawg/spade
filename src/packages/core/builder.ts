import { dirname, resolve } from 'node:path';
import type { SpecificationInput } from '../schema/index.js';
import { loadSpecification, SpecificationSchema } from '../schema/index.js';
import { Compiler } from './compiler.js';
import type { Component } from './component.js';
import type { Provider } from './provider.js';
import { ProviderRegistry } from './providers.js';
import { ComponentRegistry } from './registry.js';
import type { BuildContext, BuildPlan, BuildResult } from './types.js';

export class Builder {
    private readonly compiler: Compiler;

    constructor(
        private readonly components: ComponentRegistry = new ComponentRegistry(),
        private readonly providers: ProviderRegistry = new ProviderRegistry(),
    ) {
        this.compiler = new Compiler(components);
    }

    /** Add a language, service or tool. Throws if the category and name are already registered. */
    registerComponent(component: Component): this {
        this.components.register(component);
        return this;
    }

    /** Add a provider. Throws if the name is already registered. */
    registerProvider(provider: Provider): this {
        this.providers.register(provider);
        return this;
    }

    /** Validate a specification and compile it to a plan, without building. */
    async plan(specification: SpecificationInput): Promise<BuildPlan> {
        return this.compiler.compile(SpecificationSchema.parse(specification));
    }

    /**
     * Build a specification. `context.rootDir` is the directory that relative copy sources
     * resolve against. Default: the current working directory.
     */
    async build(
        specification: SpecificationInput,
        context: BuildContext = { rootDir: process.cwd() },
    ): Promise<BuildResult> {
        const plan = await this.plan(specification);
        const provider = this.providers.get(plan.provider);
        return provider.build(plan, context);
    }

    /** Build a YAML specification file. Copy sources resolve against the file's directory. */
    async buildFromFile(path: string): Promise<BuildResult> {
        const specificationPath = resolve(path);
        const specification = await loadSpecification(specificationPath);
        return this.build(specification, {
            rootDir: dirname(specificationPath),
        });
    }
}
