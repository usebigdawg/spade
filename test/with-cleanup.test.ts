import { describe, expect, it, vi } from 'vitest';
import { withCleanup } from '../src/packages/providers/boat/index.js';

describe('withCleanup', () => {
    it('returns the result and runs cleanup once', async () => {
        const cleanup = vi.fn().mockResolvedValue(undefined);

        await expect(withCleanup(async () => 42, cleanup, 'x')).resolves.toBe(42);
        expect(cleanup).toHaveBeenCalledOnce();
    });

    it('rethrows the work error when cleanup succeeds', async () => {
        const error = new Error('work');
        const cleanup = vi.fn().mockResolvedValue(undefined);

        await expect(withCleanup(() => Promise.reject(error), cleanup, 'x')).rejects.toBe(error);
        expect(cleanup).toHaveBeenCalledOnce();
    });

    it('throws when work succeeds but cleanup fails', async () => {
        await expect(
            withCleanup(
                async () => 1,
                () => Promise.reject(new Error('cleanup')),
                'disk cleanup',
            ),
        ).rejects.toThrow('Operation succeeded but disk cleanup failed');
    });

    it('combines both errors when work and cleanup fail', async () => {
        const work = new Error('work');
        const cleanup = new Error('cleanup');

        const result = withCleanup(
            () => Promise.reject(work),
            () => Promise.reject(cleanup),
            'x',
        );

        await expect(result).rejects.toBeInstanceOf(AggregateError);
        await expect(result).rejects.toMatchObject({ errors: [work, cleanup], cause: work });
    });
});
