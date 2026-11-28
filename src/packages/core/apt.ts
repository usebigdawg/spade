import type { BuildInstruction, RunInstruction } from './types.js';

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
    /**
     * Existing source files that contain this text are removed first. Default: `url`.
     * Base images often have the repository already, with a different key path, and apt
     * rejects conflicting Signed-By values.
     */
    replaces?: string;
}

/** Add an apt repository. The compiler runs all repository steps before one apt-get update. */
export interface AptRepositoryStep {
    type: 'apt-repository';
    repository: AptRepository;
}

/** Install apt packages. The compiler merges all install steps into one apt-get install. */
export interface AptInstallStep {
    type: 'apt-install';
    packages: string[];
}

/** What a component returns: provider instructions, or apt steps that the compiler merges. */
export type ComponentStep = BuildInstruction | AptRepositoryStep | AptInstallStep;

/** Packages that repository setup needs (download, verify and convert keys). */
export const APT_PREREQUISITES = ['curl', 'ca-certificates', 'gnupg'];

const PACKAGE_NAME = /^[a-z0-9][a-z0-9+.-]*$/;

function root(command: string): RunInstruction {
    return { type: 'run', command, user: 'root' };
}

function quote(value: string): string {
    return `'${value.replace(/'/g, "'\\''")}'`;
}

function addRepository(repository: AptRepository): RunInstruction {
    const keyPath = `/etc/apt/keyrings/${repository.name}.gpg`;
    const download = repository.dearmor
        ? `curl -fsSL ${repository.keyUrl} | gpg --dearmor --yes -o ${keyPath}`
        : `curl -fsSL ${repository.keyUrl} -o ${keyPath}`;
    const source = `deb [arch=$(dpkg --print-architecture) signed-by=${keyPath}] ${repository.url} ${repository.suite} ${repository.components}`;

    return root(
        [
            `grep -lsF -- ${quote(repository.replaces ?? repository.url)} /etc/apt/sources.list.d/* | xargs -r rm -f --`,
            'install -d -m 0755 /etc/apt/keyrings',
            download,
            `chmod a+r ${keyPath}`,
            `. /etc/os-release && echo "${source}" > /etc/apt/sources.list.d/${repository.name}.list`,
        ].join(' && '),
    );
}

/**
 * Convert apt steps to instructions, in this order:
 * 1. apt-get update + prerequisites, if there are repositories
 * 2. one instruction per repository
 * 3. one apt-get update + one apt-get install with all packages
 * 4. all other steps, in their original order
 */
export function lowerAptSteps(steps: ComponentStep[]): BuildInstruction[] {
    const repositories = new Map<string, AptRepository>();
    const packages = new Set<string>();
    const rest: BuildInstruction[] = [];

    for (const step of steps) {
        switch (step.type) {
            case 'apt-repository': {
                const existing = repositories.get(step.repository.name);
                if (existing && JSON.stringify(existing) !== JSON.stringify(step.repository)) {
                    throw new Error(`Conflicting apt repositories named ${step.repository.name}`);
                }
                repositories.set(step.repository.name, step.repository);
                break;
            }
            case 'apt-install':
                for (const name of step.packages) {
                    if (!PACKAGE_NAME.test(name)) {
                        throw new Error(`Invalid package name: ${name}`);
                    }
                    packages.add(name);
                }
                break;
            default:
                rest.push(step);
        }
    }

    const instructions: BuildInstruction[] = [];

    if (repositories.size > 0) {
        instructions.push(
            root('apt-get update'),
            root(`apt-get install -y ${APT_PREREQUISITES.join(' ')}`),
            ...Array.from(repositories.values(), addRepository),
        );
        for (const name of APT_PREREQUISITES) {
            packages.delete(name);
        }
    }

    if (repositories.size > 0 || packages.size > 0) {
        instructions.push(root('apt-get update'));
    }

    if (packages.size > 0) {
        instructions.push(root(`apt-get install -y ${Array.from(packages).join(' ')}`));
    }

    return [...instructions, ...rest];
}
