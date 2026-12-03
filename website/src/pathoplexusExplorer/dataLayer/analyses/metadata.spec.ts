import { describe, expect, test } from 'vitest';

import { credits, datePrecisionCounts, hostGroupCounts, submittingGroups } from './metadata.ts';

describe('the host groups', () => {
    const host = (name: string | null, taxon: string | null, n: number) => ({
        hostNameScientific: name,
        hostTaxonId: taxon,
        n,
    });

    test('count each group once, the largest first, with its recorded names the most frequent first', () => {
        const groups = hostGroupCounts([
            host('Homo sapiens', '9606', 10),
            host('Aedes aegypti', '7159', 2),
            host('Culex pipiens', '7175', 3),
            host('Aedes aegypti', null, 1),
            host(null, null, 4),
        ]);
        expect(groups.map(({ group, n }) => [group, n])).toEqual([
            ['human', 10],
            ['vector', 6],
            ['unknown', 4],
        ]);
        expect(hostGroupCounts([host(null, null, 20), host('Homo sapiens', '9606', 1)])[0].group).toBe('human');
        expect(groups[1].names).toEqual([
            { name: 'Aedes aegypti', n: 3 },
            { name: 'Culex pipiens', n: 3 },
        ]);
        expect(groups[2].names).toEqual([]);
    });

    test('are none without rows', () => {
        expect(hostGroupCounts([])).toEqual([]);
    });
});

describe('the submitting groups', () => {
    test('are told apart by ID, and a name that two groups share is followed by the ID', () => {
        const groups = submittingGroups([
            { groupId: 1, groupName: 'Lab', n: 3 },
            { groupId: 2, groupName: 'Lab', n: 5 },
            { groupId: 3, groupName: 'Other', n: 5 },
            { groupId: 4, groupName: 'Empty', n: 0 },
            { groupId: null, groupName: null, n: 1 },
        ]);
        expect(groups).toEqual([
            { label: 'Lab (group 2)', n: 5 },
            { label: 'Other', n: 5 },
            { label: 'Lab (group 1)', n: 3 },
            { label: 'Unknown', n: 1 },
        ]);
    });

    test('add up the names that one group has submitted under', () => {
        expect(
            submittingGroups([
                { groupId: 1, groupName: 'Old name', n: 3 },
                { groupId: 1, groupName: 'New name', n: 2 },
            ]),
        ).toEqual([{ label: 'Old name', n: 5 }]);
    });
});

test('a credit field counts each recorded value as a whole, the most frequent first', () => {
    expect(
        credits(
            [
                { authors: 'B, A', n: 2 },
                { authors: 'A, B', n: 2 },
                { authors: null, n: 7 },
                { authors: 'C', n: 0 },
            ],
            'authors',
        ),
    ).toEqual([
        { label: 'Unknown', n: 7 },
        { label: 'A, B', n: 2 },
        { label: 'B, A', n: 2 },
    ]);
});

test('each collection date range counts at its precision', () => {
    const range = (lower: string | null, upper: string | null, n: number) => ({
        sampleCollectionDateRangeLower: lower,
        sampleCollectionDateRangeUpper: upper,
        n,
    });
    const counts = datePrecisionCounts([
        range('2024-05-03', '2024-05-03', 1),
        range('2024-05-01', '2024-05-31', 2),
        range('2024-05-01', '2024-05-20', 4),
        range('2024-01-01', '2024-12-31', 8),
        range('2023-01-01', '2024-12-31', 16),
        range(null, '2024-12-31', 32),
    ]);
    expect(Object.fromEntries(counts)).toEqual({ day: 1, month: 6, year: 8, wider: 16, none: 32 });
});
