import { expect, test } from 'vitest';

import { collectionYearsOf } from './collectionYears.ts';

test('the collection years run from the earliest to the latest recorded year, written with four digits', () => {
    expect(collectionYearsOf([{ first: '2019-05-01', last: '2022-01-31' }])).toEqual(['2019', '2020', '2021', '2022']);
    expect(collectionYearsOf([{ first: '2024-01-01', last: '2024-12-31' }])).toEqual(['2024']);
    expect(collectionYearsOf([{ first: '0999-01-01', last: '1000-01-01' }])).toEqual(['0999', '1000']);
});

test('there are no collection years without a recorded date', () => {
    expect(collectionYearsOf([])).toEqual([]);
    expect(collectionYearsOf([{ first: null, last: null }])).toEqual([]);
});
