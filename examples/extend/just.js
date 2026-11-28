// A custom tool component: installs `just` from its install script.
import { defineComponent, prerequisites, requireUbuntu, root } from '@usebigdawg/spade';

export const just = defineComponent({
    name: 'just',
    category: 'tool',

    resolve(config, context) {
        requireUbuntu('just', context);

        const { version, ...unknown } = config;
        if (Object.keys(unknown).length > 0) {
            throw new Error(`Unknown just config: ${Object.keys(unknown).join(', ')}`);
        }

        const tag = version ? ` --tag ${version}` : '';

        return [
            prerequisites(),
            root(
                `curl --proto '=https' --tlsv1.2 -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin${tag}`,
            ),
        ];
    },
});
