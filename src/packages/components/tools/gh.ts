import { z } from 'zod';
import type { Component } from '../../core/component.js';
import { aptInstall, aptRepository, prerequisites, requireUbuntu } from '../shared.js';

const GhConfigSchema = z.object({}).strict();

/** Installs the GitHub CLI from cli.github.com. */
export const GhComponent: Component = {
    name: 'gh',

    category: 'tool',

    async resolve(config, context) {
        GhConfigSchema.parse(config);

        requireUbuntu('GitHub CLI', context);

        return [
            ...prerequisites(),
            ...aptRepository({
                name: 'githubcli',
                keyUrl: 'https://cli.github.com/packages/githubcli-archive-keyring.gpg',
                url: 'https://cli.github.com/packages',
                suite: 'stable',
                components: 'main',
            }),
            ...aptInstall(['gh']),
        ];
    },
};
