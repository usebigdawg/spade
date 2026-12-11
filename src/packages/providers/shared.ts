const SANDBOX_HOME = '/home/user';

/** Resolve a sandbox path. Relative paths resolve against the sandbox home directory. */
export function resolveSandboxPath(path: string): string {
    return path.startsWith('/') ? path : `${SANDBOX_HOME}/${path}`;
}

/**
 * Run work, then always run cleanup. A cleanup failure is never silent: it is
 * thrown on success, and combined with the work error in an AggregateError on failure.
 */
export async function withCleanup<T>(
    work: () => Promise<T>,
    cleanup: () => Promise<void>,
    label: string,
): Promise<T> {
    let result: T;
    try {
        result = await work();
    } catch (error) {
        try {
            await cleanup();
        } catch (cleanupError) {
            throw new AggregateError(
                [error, cleanupError],
                `Operation failed and ${label} also failed`,
                { cause: error },
            );
        }
        throw error;
    }

    try {
        await cleanup();
    } catch (cleanupError) {
        throw new Error(`Operation succeeded but ${label} failed`, { cause: cleanupError });
    }

    return result;
}

export function escapeShell(value: string): string {
    return `'${value.replace(/'/g, "'\\''")}'`;
}
