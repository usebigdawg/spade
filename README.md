# Spade

Create sandbox snapshots from one YAML file, on any provider.

Each sandbox provider has its own API and image format. With Spade you define the environment
once and build it on any supported provider. To change provider, change one line.

## Features

- **Provider-agnostic specs**: one YAML file for OS, languages, services, tools, packages, env
  vars, files and tests.
- **Spec validation before building**: invalid values and unknown keys fail before a sandbox is
  created.
- **Build tests**: test steps must pass, or no snapshot is saved.
- **Boot-enabled services**: Postgres, Redis and MySQL start when the snapshot boots.
- **Local file copy**: copy files from your machine into the snapshot.
- **Merged apt installs**: one `apt-get install` for all components, with at most two
  `apt-get update` runs.
- **Automatic cleanup**: the sandbox is deleted after every build, also after a failure.
- **CLI and SDK**: `spade build <file>` or `createBuilder()` in Node.js.
- **Extensible**: register your own components and providers from JS or TS.

## Quick start

Requires Node.js 22.19 or later.

```sh
npm install @usebigdawg/spade
export BOAT_API_KEY=...     # your provider credentials, or put them in .env
```

Write a spec:

```yaml
# template.yml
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

Build it:

```sh
npx spade build template.yml
```

## Specification

| Key         | Required | Description                                                            |
| ----------- | -------- | ---------------------------------------------------------------------- |
| `version`   | Yes      | Spec format version. Must be `1`.                                      |
| `name`      | Yes      | Snapshot name.                                                         |
| `provider`  | Yes      | Provider to build on. See [Providers](#providers).                     |
| `os`        | No       | `distribution` and `version`. Default: Ubuntu 24.04.                   |
| `languages` | No       | Map of language components. See [Components](#components).             |
| `services`  | No       | Map of service components.                                             |
| `tools`     | No       | Map of tool components.                                                |
| `packages`  | No       | List of apt packages.                                                  |
| `env`       | No       | Env vars for all build and test steps.                                 |
| `workdir`   | No       | Working directory for all steps. Relative paths start at `/home/user`. |
| `build`     | No       | Steps in order: `run: <command>` or `copy: { source, destination }`.   |
| `test`      | No       | `run` steps. All must exit 0, or no snapshot is saved.                 |

A component with no config can have an empty value (`redis:`). See
[`examples/template.yml`](examples/template.yml) for a full example.

## Providers

| Provider                 | `provider` | Environment variables                                                            |
| ------------------------ | ---------- | -------------------------------------------------------------------------------- |
| [Boat](https://boat.dev) | `boat`     | `BOAT_API_KEY`, `BOAT_BASE_URL` (optional)                                       |
| [E2B](https://e2b.dev)   | `e2b`      | `E2B_API_KEY`, `E2B_API_URL`, `E2B_SANDBOX_URL`, `E2B_TEMPLATE` (default `base`) |

For self-hosted E2B, set `E2B_API_URL` and `E2B_SANDBOX_URL` to your control API and sandbox
gateway URLs. If Cloudflare Access protects the control API, set `CF_ACCESS_CLIENT_ID` and
`CF_ACCESS_CLIENT_SECRET`.

Set `os` to match the base template. For a Debian 12 `base` template:

```yaml
version: 1
name: development
provider: e2b
os: { distribution: debian, version: "12" }
packages: [git]
test:
  - run: git --version
```

Spade supports `packages` and custom build steps on Debian. The built-in language, tool and
service components require an Ubuntu template. E2B saves a named full snapshot after the tests
pass. Use the returned `id` with `Sandbox.create()` on the same E2B instance. Reusing the spec
name updates the named snapshot on E2B.

## Components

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

## SDK

```js
import { createBuilder } from '@usebigdawg/spade';

// Built-in components and providers. Credentials come from process.env.
const builder = createBuilder();

// Build from a file. Copy sources resolve against the file's directory.
await builder.buildFromFile('template.yml');

// Build from an object. It gets the same validation as a file.
await builder.build({
    version: 1,
    name: 'development',
    provider: 'boat',
    languages: { node: { version: 22 } },
});

// Compile to a plan without building, to inspect the steps.
const plan = await builder.plan({ version: 1, name: 'development', provider: 'boat' });
```

## Extending Spade

Custom components and providers are registered on the builder, and then work the same as the
built-in ones.

### Custom component

A component is a language, service or tool. `resolve` receives the component's config from the
spec and returns the steps that install it.

```js
// just.js
import { defineComponent, prerequisites, root } from '@usebigdawg/spade';

export const just = defineComponent({
    name: 'just',
    category: 'tool', // 'language' | 'service' | 'tool'

    resolve(config, context) {
        const tag = config.version ? ` --tag ${config.version}` : '';

        return [
            prerequisites(), // curl, ca-certificates, gnupg
            root(
                `curl -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin${tag}`,
            ),
        ];
    },
});
```

| Helper                      | Returns                                                 |
| --------------------------- | ------------------------------------------------------- |
| `root(command)`             | A step that runs as root                                |
| `aptInstall(packages)`      | An apt install step                                     |
| `aptRepository(repo)`       | An apt repository step: key URL, repository URL, suite  |
| `prerequisites()`           | An apt install step for curl, ca-certificates and gnupg |
| `enableService(unit)`       | A step that enables a systemd unit                      |
| `requireUbuntu(label, ctx)` | Nothing. Throws if the OS is not Ubuntu.                |

Spade merges the apt steps of all components into one batch: it installs the prerequisites, adds
all repositories, runs `apt-get update`, and runs one `apt-get install`. Other steps run after the batch, in order. Use
`aptInstall` and `aptRepository` and not `apt-get` in `root()`, or each component runs its own
`apt-get update`.

### Custom provider

A provider receives the compiled plan and builds the snapshot on its platform.

```js
// my-provider.js
import { defineProvider } from '@usebigdawg/spade';

export const myProvider = defineProvider({
    name: 'my-cloud',

    async validate(plan) {
        // Throw for plans this platform cannot build.
    },

    async build(plan, context) {
        // 1. Create a sandbox.
        // 2. Run plan.instructions, then plan.tests. Copy sources resolve against context.rootDir.
        // 3. Save the snapshot and delete the sandbox.
        return { id, name: plan.name, provider: 'my-cloud', duration, createdAt };
    },
});
```

### Register and build

```js
import { createBuilder } from '@usebigdawg/spade';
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

A runnable version is in [`examples/extend/`](examples/extend/). Its provider writes the plan to
a bash script instead of a snapshot:

```sh
npm run build && node examples/extend/index.js
```

## Development

```sh
npm install
npm run dev -- build examples/template.yml
npm test          # unit tests
npm run check     # lint and format, with fixes
npm run ci        # lint, typecheck, tests
```

Git hooks (lefthook) install on `npm install`. Pre-commit formats the staged files. Pre-push
runs `npm run ci`.

## Tell your agent

Give this prompt to your coding agent to get a spec for your project:

```text
Read the Spade README at https://github.com/usebigdawg/spade. Look at this repository and find the
languages, services, tools and apt packages it needs. Write a spade.yml spec for it, with test
steps that check each one, and build it with `npx @usebigdawg/spade build spade.yml`.
```
