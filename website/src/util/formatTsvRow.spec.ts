import { expect, test } from 'vitest';

import { formatTsvRow } from './formatTsvRow.ts';

test('a row keeps each field on one line and an empty column for a missing value', () => {
    expect(formatTsvRow(['a\tb', 'line\r\nbreak', null, 3])).toBe('a b\tline break\t\t3');
});

test('text that a spreadsheet would evaluate as a formula is written as text, and numbers stay numbers', () => {
    expect(formatTsvRow(['=1+1', '+A1', '-2+3', '@SUM(A1)', ' =1', 'A=1', -2])).toBe(
        "'=1+1\t'+A1\t'-2+3\t'@SUM(A1)\t' =1\tA=1\t-2",
    );
});
