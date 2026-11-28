import { z } from 'zod';
import type { Component } from '../../core/component.js';
import {
    aptInstall,
    aptRepository,
    enableService,
    prerequisites,
    requireUbuntu,
} from '../shared.js';

const RedisConfigSchema = z.object({}).strict();

/** Installs the latest Redis from packages.redis.io. Version pinning is not supported yet. */
export const RedisComponent: Component = {
    name: 'redis',

    category: 'service',

    async resolve(config, context) {
        RedisConfigSchema.parse(config);

        requireUbuntu('Redis', context);

        return [
            ...prerequisites(),
            ...aptRepository({
                name: 'redis',
                keyUrl: 'https://packages.redis.io/gpg',
                dearmor: true,
                url: 'https://packages.redis.io/deb',
                suite: '$VERSION_CODENAME',
                components: 'main',
            }),
            ...aptInstall(['redis']),
            enableService('redis-server'),
        ];
    },
};
