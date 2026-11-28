import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { VersionSchema } from '../../schema/specification.js';
import { prerequisites, requireUbuntu, root, SEMVER } from '../shared.js';

const UvConfigSchema = z.object({ version: VersionSchema.optional() }).strict();

/** Installs uv and uvx to /usr/local/bin. Version: x.y.z, default latest. */
export const UvComponent: Component = {
    name: 'uv',

    category: 'tool',

    async resolve(config, context) {
        const { version } = UvConfigSchema.parse(config);

        requireUbuntu('uv', context);

        if (version !== undefined && !SEMVER.test(version)) {
            throw new Error('uv version must be x.y.z, for example 0.9.0');
        }

        const url = version
            ? `https://astral.sh/uv/${version}/install.sh`
            : 'https://astral.sh/uv/install.sh';

        return [
            ...prerequisites(),
            root(`curl -LsSf ${url} | env UV_INSTALL_DIR=/usr/local/bin UV_NO_MODIFY_PATH=1 sh`),
        ];
    },
};
