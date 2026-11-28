import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { VersionSchema } from '../../schema/specification.js';
import { aptInstall, aptRepository, MAJOR_VERSION, requireUbuntu } from '../shared.js';

const NodeConfigSchema = z
    .object({
        version: VersionSchema,
    })
    .strict();

/** Installs Node.js and npm from the NodeSource apt repository. */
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
            aptRepository({
                name: 'nodesource',
                keyUrl: 'https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key',
                dearmor: true,
                url: `https://deb.nodesource.com/node_${version}.x`,
                suite: 'nodistro',
                components: 'main',
                // Remove sources for all Node.js versions, so apt cannot pick a different major.
                replaces: 'deb.nodesource.com',
            }),
            aptInstall(['nodejs']),
        ];
    },
};
