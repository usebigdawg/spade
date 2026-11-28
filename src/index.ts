import { loadSpecification } from './packages/schema/index.js';
import { createComponentRegistry } from './packages/components/index.js';
import { createProviderRegistry } from './packages/providers/index.js';
import { Compiler } from './packages/core/index.js';
import { dirname, resolve } from 'node:path';

import { config } from 'dotenv';
config();

async function main() {
  const specificationPath = resolve('./tests/template.yml');

  const spec = await loadSpecification(specificationPath);

  const components = createComponentRegistry();
  const providers = createProviderRegistry();

  const compiler = new Compiler(components);

  const plan = await compiler.compile(spec);

  const provider = providers.get(plan.provider);

  console.log('Provider:', provider.name);
  console.log('Template:', plan.name);
  console.log('Instructions:', plan.instructions.length);

  const result = await provider.build(plan, {
    rootDir: dirname(specificationPath),
  });

  console.dir(result, { depth: null });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});