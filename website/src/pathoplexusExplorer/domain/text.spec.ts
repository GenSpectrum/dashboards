import { expect, test } from 'vitest';

import { compareNames } from './text.ts';

test('names are ordered with the numbers in them in numeric order, the same in every browser', () => {
    expect(['A.10', 'A.9', 'B', 'a.2'].sort(compareNames)).toEqual(['a.2', 'A.9', 'A.10', 'B']);
    expect(['Österreich', 'Oman', 'Zambia'].sort(compareNames)).toEqual(['Oman', 'Österreich', 'Zambia']);
});
