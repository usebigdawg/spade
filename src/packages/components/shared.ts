import type { ComponentContext } from '../core/component.js';
import type { RunInstruction } from '../core/types.js';

export const MAJOR_VERSION = /^\d+$/;
export const SEMVER = /^\d+\.\d+\.\d+$/;

export function root(command: string): RunInstruction {
    return { type: 'run', command, user: 'root' };
}

export function requireUbuntu(label: string, context: ComponentContext): void {
    if (context.os.distribution !== 'ubuntu') {
        throw new Error(`${label} does not support ${context.os.distribution}`);
    }
}

/** Install the tools that the apt repository setup and installer scripts need. */
export function prerequisites(): RunInstruction[] {
    return [root('apt-get update'), root('apt-get install -y curl ca-certificates gnupg')];
}

export interface AptRepository {
    /** File name in /etc/apt/sources.list.d and /etc/apt/keyrings, without extension. */
    name: string;
    keyUrl: string;
    /** True when the key is ASCII-armored and must be converted with gpg --dearmor. */
    dearmor?: boolean;
    /** Repository URL. */
    url: string;
    /** Suite. `$VERSION_CODENAME` expands to the Ubuntu codename (for example noble). */
    suite: string;
    components: string;
}

/**
 * Add a signed apt repository. The key goes to /etc/apt/keyrings.
 * Existing source files for the same URL are removed first: base images often have the
 * repository already, with a different key path, and apt rejects conflicting Signed-By values.
 */
export function aptRepository(repository: AptRepository): RunInstruction[] {
    const keyPath = `/etc/apt/keyrings/${repository.name}.gpg`;
    const download = repository.dearmor
        ? `curl -fsSL ${repository.keyUrl} | gpg --dearmor --yes -o ${keyPath}`
        : `curl -fsSL ${repository.keyUrl} -o ${keyPath}`;
    const source = `deb [arch=$(dpkg --print-architecture) signed-by=${keyPath}] ${repository.url} ${repository.suite} ${repository.components}`;

    return [
        root(`grep -lsF -- '${repository.url}' /etc/apt/sources.list.d/* | xargs -r rm -f --`),
        root('install -d -m 0755 /etc/apt/keyrings'),
        root(download),
        root(`chmod a+r ${keyPath}`),
        root(
            `. /etc/os-release && echo "${source}" > /etc/apt/sources.list.d/${repository.name}.list`,
        ),
    ];
}

export function aptInstall(packages: string[]): RunInstruction[] {
    return [root('apt-get update'), root(`apt-get install -y ${packages.join(' ')}`)];
}

/** Enable a systemd unit so that it starts when a restored sandbox boots. */
export function enableService(unit: string): RunInstruction {
    return root(`systemctl enable ${unit}`);
}
