// A custom provider: writes the plan to a bash script instead of building a snapshot.
// Use it to see what a build will run, or to run the plan on your own machine.
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineProvider } from '@usebigdawg/spade';

const quote = value => `'${value.replace(/'/g, "'\\''")}'`;

export const scriptProvider = defineProvider({
    name: 'script',

    async validate(plan) {
        if (plan.provider !== 'script') {
            throw new Error(`Cannot build ${plan.provider} plan with the script provider`);
        }
    },

    async build(plan, context) {
        const startedAt = Date.now();
        await this.validate(plan);

        const line = instruction => {
            if (instruction.type === 'copy') {
                return `cp -- ${quote(resolve(context.rootDir, instruction.source))} ${quote(instruction.destination)}`;
            }
            return instruction.user === 'root'
                ? `sudo bash -c ${quote(instruction.command)}`
                : instruction.command;
        };

        const script = [
            '#!/usr/bin/env bash',
            'set -euo pipefail',
            ...Object.entries(plan.env).map(([key, value]) => `export ${key}=${quote(value)}`),
            ...(plan.workdir
                ? [`mkdir -p ${quote(plan.workdir)}`, `cd ${quote(plan.workdir)}`]
                : []),
            '',
            '# Build',
            ...plan.instructions.map(line),
            '',
            '# Tests',
            ...plan.tests.map(line),
            '',
        ].join('\n');

        const path = join(tmpdir(), `${plan.name}.sh`);
        await writeFile(path, script, { mode: 0o755 });

        return {
            id: path,
            name: plan.name,
            provider: this.name,
            duration: Date.now() - startedAt,
            createdAt: new Date(),
        };
    },
});
