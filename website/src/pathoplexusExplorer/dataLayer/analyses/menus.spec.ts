import { describe, expect, test } from 'vitest';

import { countryMenu, namesPlaceholder, subtypeValues } from './menus.ts';
import { HIERARCHY } from '../../test/hierarchy.fixture.ts';

describe('the values of a level menu', () => {
    test('count each lineage with its descendants, the most frequent first', () => {
        const rows = [
            { lineage: 'A.D.1', n: 3 },
            { lineage: 'A.D.5.2', n: 2 },
            { lineage: 'A.2', n: 4 },
        ];
        const values = subtypeValues(rows, 'lineage', HIERARCHY('rsv_a', 'lineage'));
        expect(values.find((entry) => entry.value === 'A.D')?.n).toBe(5);
        expect(values.find((entry) => entry.value === 'A')?.n).toBe(9);
        expect(values[0]).toMatchObject({ value: 'A', n: 9 });
    });

    test('leave out the values that stand for no lineage', () => {
        const rows = [
            { clade: 'Ib', n: 3 },
            { clade: 'None', n: 5 },
            { clade: null, n: 2 },
        ];
        expect(subtypeValues(rows, 'clade', undefined).map((entry) => entry.value)).toEqual(['Ib']);
    });
});

test('the place menu lists today’s countries, historical names counted under them, the most frequent first', () => {
    const rows = [
        { geoLocCountry: 'Zaire', n: 2 },
        { geoLocCountry: 'Democratic Republic of the Congo', n: 3 },
        { geoLocCountry: 'Brazil', n: 5 },
        { geoLocCountry: 'Pacific Ocean', n: 9 },
    ];
    expect(countryMenu(rows).map(({ value, n }) => [value, n])).toEqual([
        ['Brazil', 5],
        ['Democratic Republic of the Congo', 5],
    ]);
});

test('a subject that names a placeholder of an unassigned value names none that a picker offers', () => {
    expect(namesPlaceholder([{ column: 'lineage', value: 'A.D' }])).toBe(false);
    expect(namesPlaceholder([{ column: 'lineage', value: 'None' }])).toBe(true);
    expect(namesPlaceholder([{ column: 'lineage', value: '(unassigned)' }])).toBe(true);
});
