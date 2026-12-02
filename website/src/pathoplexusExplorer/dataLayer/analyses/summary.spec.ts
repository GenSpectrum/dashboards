import { expect, test } from 'vitest';

import { areaLevelBelow, countsWithoutComparison, admin1Count, rankAreas } from './areas.ts';
import { collectionDatesOf, summaryOf } from './summary.ts';

test('all sequences contribute to the total, country aliases count once, and group IDs survive renames', () => {
    const places = [
        { geoLocCountry: 'Brazil', n: 8 },
        { geoLocCountry: 'Zaire', n: 2 },
        { geoLocCountry: 'Democratic Republic of the Congo', n: 4 },
        { geoLocCountry: 'Pacific Ocean', n: 1 },
        { geoLocCountry: 'Uganda', n: 0 },
    ];
    const groups = [
        { groupId: 0, groupName: 'First name', n: 2 },
        { groupId: 0, groupName: 'Second name', n: 8 },
        { groupId: 1, groupName: 'Second name', n: 2 },
        { groupId: 2, n: 0 },
        { groupId: null, n: 3 },
    ];
    const world = { level: 'world' } as const;
    expect(
        rankAreas(areaLevelBelow(world), countsWithoutComparison(places))
            .filter((area) => area.own > 0)
            .map(({ name, own }) => [name, own]),
    ).toEqual([
        ['Brazil', 8],
        ['Democratic Republic of the Congo', 6],
    ]);
    expect(summaryOf(places, groups)).toEqual({ n: 15, countries: 2, groups: 2 });
});

test('the four bounds are independent and only include entries with collection dates', () => {
    const dated = (lower: string | null, upper: string | null, n = 1) => ({
        sampleCollectionDateRangeLower: lower,
        sampleCollectionDateRangeUpper: upper,
        n,
    });
    const undated = dated(null, '2026-03-04');
    expect(collectionDatesOf([undated])).toBeNull();
    const known = dated('2024-09-01', '2024-12-31');
    expect(collectionDatesOf([known, dated('2025-01-01', null)])).toBeNull();
    expect(collectionDatesOf([dated('2025-01-01', '2024-01-01'), known])).toBeNull();
    expect(
        collectionDatesOf([
            undated,
            dated('2020-01-01', '2020-12-31'),
            dated('2020-03-01', '2020-03-01'),
            dated('2024-01-01', '2024-12-31'),
            known,
            dated('1990-01-01', '1990-01-01', 0),
        ]),
    ).toEqual({
        earliestFrom: '2020-01-01',
        earliestTo: '2020-03-01',
        latestFrom: '2024-09-01',
        latestTo: '2024-12-31',
    });
});

test('the administrative count requires identifiable divisions in the selected country', () => {
    const portugal = { level: 'country', country: 'Portugal' } as const;
    const imported = [{ geoLocCountry: 'Portugal', geoLocAdmin1: 'imported from Brazil', n: 12 }];
    expect(admin1Count(portugal.country, imported)).toBeUndefined();
    expect(rankAreas(areaLevelBelow(portugal), countsWithoutComparison(imported))).toEqual([]);
    expect(
        admin1Count('Brazil', [
            { geoLocCountry: 'Brazil', geoLocAdmin1: 'RJ', n: 2 },
            { geoLocCountry: 'Brazil', geoLocAdmin1: 'Rio de Janeiro', n: 3 },
            { geoLocCountry: 'Brazil', geoLocAdmin1: 'imported', n: 1 },
        ]),
    ).toBe(1);
});

test('areas with the same counts are ranked by name, whatever order the rows came in', () => {
    const world = areaLevelBelow({ level: 'world' });
    const rows = [
        { geoLocCountry: 'Kenya', n: 5 },
        { geoLocCountry: 'Brazil', n: 5 },
        { geoLocCountry: 'Chile', n: 9 },
    ];
    const names = (ordered: typeof rows) => rankAreas(world, countsWithoutComparison(ordered)).map((area) => area.name);
    expect(names(rows)).toEqual(['Chile', 'Brazil', 'Kenya']);
    expect(names([...rows].reverse())).toEqual(['Chile', 'Brazil', 'Kenya']);
});
