import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { VersionSchema } from '../../schema/specification.js';
import { prerequisites, requireUbuntu, root, SEMVER } from '../shared.js';

const BunConfigSchema = z.object({ version: VersionSchema.optional() }).strict();

/** Installs bun to /usr/local/bin. Version: x.y.z, default latest. */
export const BunComponent: Component = {
    name: 'bun',

    category: 'tool',

    async resolve(config, context) {
        const { version } = BunConfigSchema.parse(config);

        requireUbuntu('Bun', context);

        if (version !== undefined && !SEMVER.test(version)) {
            throw new Error('Bun version must be x.y.z, for example 1.3.0');
        }

        const tag = version ? ` -s bun-v${version}` : '';

        return [
            ...prerequisites(),
            // The Bun installer needs unzip.
            root('apt-get install -y unzip'),
            root(`curl -fsSL https://bun.sh/install | env BUN_INSTALL=/usr/local bash${tag}`),
        ];
    },
};
