import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { aptInstall, enableService, requireUbuntu } from '../shared.js';

const MysqlConfigSchema = z.object({}).strict();

/** Installs mysql-server from the Ubuntu archive (MySQL 8.0 on Ubuntu 24.04). */
export const MysqlComponent: Component = {
    name: 'mysql',

    category: 'service',

    async resolve(config, context) {
        MysqlConfigSchema.parse(config);

        requireUbuntu('MySQL', context);

        return [...aptInstall(['mysql-server']), enableService('mysql')];
    },
};
