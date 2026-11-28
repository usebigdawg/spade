import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { VersionSchema } from '../../schema/specification.js';
import {
    aptInstall,
    aptRepository,
    enableService,
    MAJOR_VERSION,
    prerequisites,
    requireUbuntu,
} from '../shared.js';

const PostgresConfigSchema = z.object({ version: VersionSchema }).strict();

export const PostgresComponent: Component = {
    name: 'postgres',

    category: 'service',

    async resolve(config, context) {
        const { version } = PostgresConfigSchema.parse(config);

        requireUbuntu('PostgreSQL', context);

        if (!MAJOR_VERSION.test(version)) {
            throw new Error('PostgreSQL requires a major version, for example 17');
        }

        return [
            ...prerequisites(),
            ...aptRepository({
                name: 'pgdg',
                keyUrl: 'https://www.postgresql.org/media/keys/ACCC4CF8.asc',
                dearmor: true,
                url: 'https://apt.postgresql.org/pub/repos/apt',
                suite: '$VERSION_CODENAME-pgdg',
                components: 'main',
            }),
            ...aptInstall([`postgresql-${version}`]),
            enableService('postgresql'),
        ];
    },
};
