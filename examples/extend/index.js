// Register a custom component and a custom provider, then build.
// Run: npm run build && node examples/extend/index.js
import { createBuilder } from '@usebigdawg/spade';
import { just } from './just.js';
import { scriptProvider } from './script-provider.js';

const builder = createBuilder().registerComponent(just).registerProvider(scriptProvider);

const result = await builder.build({
    version: 1,
    name: 'extend-example',
    provider: 'script',
    languages: { node: { version: 22 } },
    tools: { just: { version: '1.36.0' }, gh: {} },
    test: [{ run: 'just --version' }],
});

console.log(`Script written to ${result.id}`);
