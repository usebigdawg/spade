# Spade

Create sandbox snapshots from one YAML file on any provider.

Each sandbox provider has its own API and image format. Spade lets you define the environment
once and build it on any supported provider. To move to a different provider, change one line.

## Features

- One YAML spec for OS, languages, services, tools, apt packages, env vars, working directory,
  build steps and tests
- Services are enabled, so they start when the snapshot boots
- Copy local files into the sandbox
- Test steps run before the snapshot is saved. A failed test stops the build.
- The spec is validated before any sandbox is created. Unknown keys are errors.
- The sandbox is always deleted, also when the build fails
- Use it as a CLI (`spade build <file>`) or as an SDK (`createBuilder()`)
- Add your own components and providers from JS or TS

## Supported providers

| Provider                 | `provider` | Environment variables                      |
| ------------------------ | ---------- | ------------------------------------------ |
| [Boat](https://boat.dev) | `boat`     | `BOAT_API_KEY`, `BOAT_BASE_URL` (optional) |

## Supported components

| Category    | Name       | Config                               |
| ----------- | ---------- | ------------------------------------ |
| `languages` | `node`     | `version`: major, required           |
| `services`  | `postgres` | `version`: major, required           |
| `services`  | `redis`    | none (latest)                        |
| `services`  | `mysql`    | none (Ubuntu archive, 8.0 on 24.04)  |
| `tools`     | `docker`   | none (latest, with Buildx + Compose) |
| `tools`     | `gh`       | none (latest)                        |
| `tools`     | `uv`       | `version`: x.y.z, optional           |
| `tools`     | `bun`      | `version`: x.y.z, optional           |

## Usage

Requires Node.js 22.12 or later.

```sh
npm install
cp .env.example .env
npm run dev -- build examples/template.yml
```

```yaml
version: 1
name: development
provider: boat

languages:
  node:
    version: 22

services:
  postgres:
    version: 17
  redis:

tools:
  gh:
  bun:
    version: 1.3.0

packages:
  - git
  - ripgrep

build:
  - run: npm install -g typescript
  - copy:
      source: ./example.json
      destination: /home/user/example.json

test:
  - run: node --version
```

If a test step fails, Spade does not create the snapshot. See
[`examples/template.yml`](examples/template.yml) for a full example.

## SDK

```js
import { createBuilder } from 'spade';

const builder = createBuilder(); // built-in components and providers, env from process.env

await builder.buildFromFile('template.yml');

// Or pass the spec as an object. It is validated like the YAML file.
await builder.build({
    version: 1,
    name: 'development',
    provider: 'boat',
    languages: { node: { version: 22 } },
});

// Compile without building, to inspect the instructions.
const plan = await builder.plan({ version: 1, name: 'development', provider: 'boat' });
```

## Extending Spade

Register your own components and providers on the builder.

### Custom component

A component is a language, service or tool. `resolve` gets the config from the spec and returns
the shell commands that install it.

```js
// just.js
import { defineComponent, prerequisites, root } from 'spade';

export const just = defineComponent({
    name: 'just',
    category: 'tool', // 'language' | 'service' | 'tool'

    resolve(config, context) {
        const tag = config.version ? ` --tag ${config.version}` : '';

        return [
            ...prerequisites(), // apt-get update + curl, ca-certificates, gnupg
            root(
                `curl -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin${tag}`,
            ),
        ];
    },
});
```

Helpers for component authors: `root`, `prerequisites`, `aptInstall`, `aptRepository`,
`enableService`, `requireUbuntu`. A step can also be `{ type: 'copy', source, destination }`.

### Custom provider

A provider gets the compiled plan and builds the snapshot on its platform.

```js
// my-provider.js
import { defineProvider } from 'spade';

export const myProvider = defineProvider({
    name: 'my-cloud',

    async validate(plan) {
        // Reject plans you cannot build before you create resources.
    },

    async build(plan, context) {
        // 1. Create a sandbox.
        // 2. Run plan.instructions, then plan.tests ({ type: 'run', command, user? } or
        //    { type: 'copy', source, destination }). Copy sources resolve against context.rootDir.
        // 3. Save the snapshot and delete the sandbox.
        return { id, name: plan.name, provider: 'my-cloud', duration, createdAt };
    },
});
```

### Register and build

```js
import { createBuilder } from 'spade';
import { just } from './just.js';
import { myProvider } from './my-provider.js';

const builder = createBuilder().registerComponent(just).registerProvider(myProvider);

await builder.build({
    version: 1,
    name: 'development',
    provider: 'my-cloud',
    tools: { just: { version: '1.36.0' }, gh: {} },
});
```

[`examples/extend/`](examples/extend/) has a runnable version. Its provider writes the plan to a
bash script instead of a snapshot (`npm run build && node examples/extend/index.js`).

## Development

```sh
npm test          # unit tests
npm run check     # lint and format, with fixes
npm run ci        # lint, typecheck, tests
```

Git hooks (lefthook) install on `npm install`. On pre-commit they format the staged files. On
pre-push they run `npm run ci`.
