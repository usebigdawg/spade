import { config } from 'dotenv';
import { Builder, Compiler } from './packages/core/index.js';
import { createComponentRegistry } from './packages/components/index.js';
import { createProviderRegistry } from './packages/providers/index.js';

export function createBuilder(): Builder {
    config();
    return new Builder(
        new Compiler(createComponentRegistry()),
        createProviderRegistry(),
    );
}

export { Builder } from './packages/core/builder.js';
export type { Specification } from './packages/schema/index.js';
export type { BuildContext, BuildResult } from './packages/core/types.js';
