import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { VersionSchema } from '../../schema/specification.js';
import { MAJOR_VERSION, prerequisites, requireUbuntu, root } from '../shared.js';

const NodeConfigSchema = z
    .object({
        version: VersionSchema,
    })
    .strict();

export const NodeComponent: Component = {
    name: 'node',

    category: 'language',

    async resolve(config, context) {
        const { version } = NodeConfigSchema.parse(config);

        requireUbuntu('Node.js', context);

        if (!MAJOR_VERSION.test(version)) {
            throw new Error('Node.js currently requires a major version');
        }

        return [
            ...prerequisites(),
            root(
                `curl -fsSL https://deb.nodesource.com/setup_${version}.x -o /tmp/nodesource_setup.sh`,
            ),
            root('bash /tmp/nodesource_setup.sh'),
            // The NodeSource setup script runs apt-get update.
            root('apt-get install -y nodejs'),
        ];
    },
};
