import { expect, test } from 'vitest';

import { combineQueryResults, readQueryData } from './queryResult.ts';

const loaded = { isLoading: false, error: null };
const loading = { isLoading: true, error: null };
const failed = (message: string) => ({ isLoading: false, error: new Error(message) });

test('combined results load while any part loads, and fail with the first error, which hides the data', () => {
    expect(combineQueryResults(1, [loaded, loading])).toEqual({ data: 1, isLoading: true, error: null });
    expect(combineQueryResults(1, [loaded, failed('a'), failed('b')])).toEqual({
        data: undefined,
        isLoading: false,
        error: new Error('a'),
    });
    expect(combineQueryResults(undefined, [])).toEqual({ data: undefined, isLoading: false, error: null });
});

test('rows that a reader rejects are an error', () => {
    expect(readQueryData(() => 2)).toEqual({ data: 2, isLoading: false, error: null });
    expect(
        readQueryData(() => {
            throw new Error('no such column');
        }).error?.message,
    ).toBe('no such column');
});
