import { z } from 'zod';
import type { Component } from '../../core/component.js';
import {
    aptInstall,
    aptRepository,
    enableService,
    prerequisites,
    requireUbuntu,
    root,
} from '../shared.js';

const DockerConfigSchema = z.object({}).strict();

/** Installs Docker Engine, Buildx and Compose from download.docker.com. */
export const DockerComponent: Component = {
    name: 'docker',

    category: 'tool',

    async resolve(config, context) {
        DockerConfigSchema.parse(config);

        requireUbuntu('Docker', context);

        return [
            ...prerequisites(),
            ...aptRepository({
                name: 'docker',
                keyUrl: 'https://download.docker.com/linux/ubuntu/gpg',
                dearmor: true,
                url: 'https://download.docker.com/linux/ubuntu',
                suite: '$VERSION_CODENAME',
                components: 'stable',
            }),
            ...aptInstall([
                'docker-ce',
                'docker-ce-cli',
                'containerd.io',
                'docker-buildx-plugin',
                'docker-compose-plugin',
            ]),
            enableService('docker'),
            // Let the default (non-root) user run docker without sudo.
            root('if [ -n "$SUDO_USER" ]; then usermod -aG docker "$SUDO_USER"; fi'),
        ];
    },
};
