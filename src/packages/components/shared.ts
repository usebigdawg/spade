import {
    APT_PREREQUISITES,
    type AptInstallStep,
    type AptRepository,
    type AptRepositoryStep,
} from '../core/apt.js';
import type { ComponentContext } from '../core/component.js';
import type { RunInstruction } from '../core/types.js';

export type { AptRepository } from '../core/apt.js';

export const MAJOR_VERSION = /^\d+$/;
export const SEMVER = /^\d+\.\d+\.\d+$/;

/** A shell command that runs as root. */
export function root(command: string): RunInstruction {
    return { type: 'run', command, user: 'root' };
}

export function requireUbuntu(label: string, context: ComponentContext): void {
    if (context.os.distribution !== 'ubuntu') {
        throw new Error(`${label} does not support ${context.os.distribution}`);
    }
}

/** Install curl, ca-certificates and gnupg. Merged with all other apt installs. */
export function prerequisites(): AptInstallStep {
    return aptInstall(APT_PREREQUISITES);
}

/** Add a signed apt repository. All repositories are added before one apt-get update. */
export function aptRepository(repository: AptRepository): AptRepositoryStep {
    return { type: 'apt-repository', repository };
}

/** Install apt packages. All installs are merged into one apt-get install. */
export function aptInstall(packages: string[]): AptInstallStep {
    return { type: 'apt-install', packages };
}

/** Enable a systemd unit so that it starts when a restored sandbox boots. */
export function enableService(unit: string): RunInstruction {
    return root(`systemctl enable ${unit}`);
}
