import { expect, test } from 'vitest';

import {
    autoGranularityFor,
    bucketAxisOf,
    countsPerBucket,
    OTHER_SERIES,
    proportionOverTime,
    seriesOverTime,
    trimEmptyBuckets,
} from './timeSeries.ts';
import { autoGranularity } from '../../domain/dates.ts';

test('the automatic resolution coarsens until most sequences can be placed', () => {
    const yearly = [
        { sampleCollectionDateRangeLower: '2007-01-01', sampleCollectionDateRangeUpper: '2007-12-31', n: 18 },
        { sampleCollectionDateRangeLower: '2008-01-01', sampleCollectionDateRangeUpper: '2008-12-31', n: 6 },
    ];
    expect(autoGranularity('2007-01-01', '2008-12-31')).toBe('month');
    expect(autoGranularityFor(yearly, '2007-01-01', '2008-12-31')).toBe('year');
});

test('the automatic resolution stays fine where most dates are exact', () => {
    const daily = [
        { sampleCollectionDateRangeLower: '2024-01-03', sampleCollectionDateRangeUpper: '2024-01-03', n: 60 },
        { sampleCollectionDateRangeLower: '2024-01-01', sampleCollectionDateRangeUpper: '2024-12-31', n: 40 },
    ];
    expect(autoGranularityFor(daily, '2024-01-01', '2025-06-30')).toBe('month');
});

const row = (lower: string | null, upper: string | null, n: number) => ({
    sampleCollectionDateRangeLower: lower,
    sampleCollectionDateRangeUpper: upper,
    n,
});

test('the axis spans the dates that the rows hold', () => {
    const axis = bucketAxisOf([row('2024-01-15', '2024-01-15', 5), row('2024-03-02', '2024-03-02', 7)]);

    expect(axis).toEqual({
        buckets: ['2024-W03', '2024-W04', '2024-W05', '2024-W06', '2024-W07', '2024-W08', '2024-W09'],
        granularity: 'week',
    });
});

test('a partial date cannot hide a bucket with a complete collection date', () => {
    const rows = [row('2020-01-01', '2020-01-01', 1), row('2024-01-01', null, 500)];
    expect(bucketAxisOf(rows)?.buckets).toEqual(['2020-W01']);
});

test('an axis of rows without a usable date is no axis at all', () => {
    expect(bucketAxisOf([row(null, null, 9)])).toBeUndefined();
});

test('a sequence is counted in its bucket, or counted apart with the reason it could not be placed', () => {
    const counted = countsPerBucket(
        [
            row('2024-01-15', '2024-01-15', 5),
            row('2024-02-04', '2024-02-04', 3),
            row(null, '2024-02-04', 2),
            row('2024-01-01', '2024-12-31', 4),
            row('2023-05-05', '2023-05-05', 6),
        ],
        ['2024-01', '2024-02'],
        'month',
    );

    expect(counted).toEqual({ counts: [5, 3], undated: 2, imprecise: 4, offAxis: 6 });
});

test('the empty periods at the ends of an axis are dropped, and the gaps between kept', () => {
    const axis = { buckets: ['2023-11', '2023-12', '2024-01', '2024-02'], granularity: 'month' as const };
    const rows = [row('2023-12-01', '2023-12-01', 1), row('2024-02-10', '2024-02-10', 2)];

    expect(trimEmptyBuckets(rows, axis).buckets).toEqual(['2023-12', '2024-01', '2024-02']);
});

test('an axis no sequence falls in is left as it is, rather than trimmed away', () => {
    const axis = { buckets: ['2024-01', '2024-02'], granularity: 'month' as const };

    expect(trimEmptyBuckets([row(null, null, 3)], axis)).toMatchObject({ ...axis, undated: 3 });
});

test('each part shown is a series of its own, and the parts beyond together are one more', () => {
    const rows = [
        { ...row('2024-01-03', '2024-01-03', 2), part: 'a' },
        { ...row('2024-02-03', '2024-02-03', 3), part: 'b' },
        { ...row('2024-02-04', '2024-02-04', 4), part: 'c' },
        { ...row('2024-02-05', '2024-02-05', 5), part: 'd' },
        { ...row(null, null, 6), part: 'a' },
    ];
    const parts = [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
        { key: 'c', label: 'C' },
        { key: 'd', label: 'D' },
    ];
    const chart = seriesOverTime(rows, parts, (entry) => String(entry.part), 2);
    const total = (values: readonly number[]) => values.reduce((sum, n) => sum + n, 0);
    expect(chart?.series.map((series) => [series.key, series.label, total(series.values)])).toEqual([
        ['a', 'A', 2],
        ['b', 'B', 3],
        [OTHER_SERIES, OTHER_SERIES, 9],
    ]);
    expect(chart?.series.every((series) => series.values.length === chart.buckets.length)).toBe(true);
    expect(chart?.undated).toBe(6);
});

test('a part without sequences is still a series, and no other series is added when every part is shown', () => {
    const rows = [{ ...row('2024-01-03', '2024-01-03', 2), part: 'a' }];
    const parts = [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
    ];
    const chart = seriesOverTime(rows, parts, (entry) => String(entry.part), 7);
    expect(chart?.series.map((series) => [series.key, series.values])).toEqual([
        ['a', [2]],
        ['b', [0]],
    ]);
    expect(seriesOverTime([row(null, null, 2)], parts, () => 'a', 7)).toBeUndefined();
});

test('the unassigned sequences are a series of their own after the other parts', () => {
    const rows = [
        { ...row('2024-01-03', '2024-01-03', 2), part: 'a' },
        { ...row('2024-01-04', '2024-01-04', 3), part: 'b' },
        { ...row('2024-01-05', '2024-01-05', 4), part: 'u' },
    ];
    const parts = [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
        { key: 'u', label: 'U', residual: true },
    ];
    const chart = seriesOverTime(rows, parts, (entry) => String(entry.part), 1);
    expect(chart?.series.map((series) => [series.key, series.values])).toEqual([
        ['a', [2]],
        [OTHER_SERIES, [3]],
        ['u', [4]],
    ]);
});

test('a proportion over time is counted on the axis of the sequences it is a proportion of', () => {
    const all = [row('2022-01-03', '2022-01-03', 4), row('2023-12-03', '2023-12-03', 10)];
    const own = [row('2022-01-03', '2022-01-03', 1), row('2023-12-03', '2023-12-03', 5)];
    const chart = proportionOverTime({ own, all });
    expect(chart?.granularity).toBe('month');
    expect(chart?.proportions.at(0)).toEqual({ own: 1, all: 4 });
    expect(chart?.proportions.at(1)).toEqual({ own: 0, all: 0 });
    expect(chart?.proportions.at(-1)).toEqual({ own: 5, all: 10 });
    expect(proportionOverTime({ own: [], all: [] })).toBeUndefined();
});

test('a chart of sequences whose dates all span more than one bar is no chart at all', () => {
    const wide = [row('2020-06-01', '2021-05-31', 3), row('2018-01-01', '2019-12-31', 2)];
    expect(seriesOverTime(wide, [{ key: 'a', label: 'A' }], () => 'a', 7)).toBeUndefined();
    expect(proportionOverTime({ own: wide, all: wide })).toBeUndefined();
});
