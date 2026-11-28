import { z } from 'zod';

import type { Component } from '../../core/component.js';
import { VersionSchema } from '../../schema/specification.js';

const NodeConfigSchema = z.object({
    version: VersionSchema,
}).strict();

export const NodeComponent: Component = {
    name: 'node',

    category: 'language',

    async resolve(config, context) {
        const { version } = NodeConfigSchema.parse(config);

        if (context.os.distribution !== 'ubuntu') {
            throw new Error(
                `Node.js does not support ${context.os.distribution}`,
            );
        }

        if (!/^\d+$/.test(version)) {
            throw new Error(
                'Node.js currently requires a major version',
            );
        }

        return [
            {
                type: 'run',
                command: 'apt-get update',
                user: 'root'
            },
            {
                type: 'run',
                command: 'apt-get install -y curl ca-certificates',
                user: 'root'
            },
            {
                type: 'run',
                command: `curl -fsSL https://deb.nodesource.com/setup_${version}.x -o /tmp/nodesource_setup.sh`,
                user: 'root'
            },
            {
                type: 'run',
                command: 'bash /tmp/nodesource_setup.sh',
                user: 'root'
            },
            {
                type: 'run',
                command: 'apt-get install -y nodejs',
                user: 'root'
            },
        ];
    },
};