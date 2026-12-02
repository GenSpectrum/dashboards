import { expect, test } from 'vitest';

import { numberSections, withRest } from './Layout.tsx';

test('sections are numbered in order, and an omitted one takes no number', () => {
    expect(numberSections(['dataset', false, 'overTime', 'metadata'])).toEqual({
        dataset: 1,
        overTime: 2,
        metadata: 3,
    });
});

test('the rows beyond the first few are folded into one, and the unknown ones always follow it', () => {
    const rows = ['a', 'b', 'unknown', 'c', 'd'];
    const rest = (left: readonly string[]) => `${left.length} more`;
    const unknown = (row: string) => row === 'unknown';
    expect(withRest(rows, 2, rest, unknown)).toEqual(['a', 'b', '2 more', 'unknown']);
    expect(withRest(rows, 4, rest, unknown)).toEqual(['a', 'b', 'c', 'd', 'unknown']);
    expect(withRest(rows, 2, rest)).toEqual(['a', 'b', '3 more']);
    expect(withRest([], 2, rest, unknown)).toEqual([]);
});
