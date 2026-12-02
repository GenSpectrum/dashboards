/**
 * The time axis of the charts over time and the sequences per bar, from rows grouped by collection date range. A
 * bar is a bucket: a week, month, quarter or year, as the granularity says. A sequence counts toward a bucket
 * only when its whole collection date range lies within it.
 */

import {
    autoGranularity,
    bucketOfRange,
    bucketsBetween,
    coarserGranularity,
    type Granularity,
} from '../../domain/dates.ts';
import { compareNames } from '../../domain/text.ts';
import { COLUMNS } from '../queries/columns.ts';
import { readCount, readOptionalText, type RhydbRow } from '../transport/row.ts';

const EARLY_OUTLIER_SHARE = 0.005;

/**
 * The span of the collection dates. The start skips the earliest 0.5% of dated sequences, so that a few very old ones
 * do not stretch the axis.
 */
function dateExtent(rows: readonly RhydbRow[]) {
    const dated = rows.flatMap((row) => {
        const lower = readOptionalText(row, COLUMNS.lower);
        const upper = readOptionalText(row, COLUMNS.upper);
        return lower === null || upper === null || readCount(row) <= 0 ? [] : [{ lower, upper, n: readCount(row) }];
    });
    dated.sort((a, b) => compareNames(a.lower, b.lower));
    const threshold = dated.reduce((total, row) => total + row.n, 0) * EARLY_OUTLIER_SHARE;
    let counted = 0;
    let from: string | undefined;
    let to: string | undefined;
    for (const row of dated) {
        counted += row.n;
        if (counted > threshold) {
            from ??= row.lower;
        }
        if (to === undefined || row.upper > to) {
            to = row.upper;
        }
    }
    return { from, to };
}

const MIN_SHARE_THAT_FITS = 0.5;

/** The share of dated sequences whose collection date range lies within one bucket of the granularity. */
function shareThatFits(rows: readonly RhydbRow[], granularity: Granularity): number {
    let dated = 0;
    let fitting = 0;
    for (const row of rows) {
        const lower = readOptionalText(row, COLUMNS.lower);
        const upper = readOptionalText(row, COLUMNS.upper);
        if (lower === null || upper === null) {
            continue;
        }
        const n = readCount(row);
        dated += n;
        if (bucketOfRange(lower, upper, granularity) !== undefined) {
            fitting += n;
        }
    }
    return dated === 0 ? 1 : fitting / dated;
}

/**
 * The granularity for a span: the one that suits its length, made coarser until at least half of the dated
 * sequences fit within one bucket.
 */
export function autoGranularityFor(rows: readonly RhydbRow[], from: string, to: string): Granularity {
    let granularity = autoGranularity(from, to);
    for (;;) {
        if (shareThatFits(rows, granularity) >= MIN_SHARE_THAT_FITS) {
            return granularity;
        }
        const coarser = coarserGranularity(granularity);
        if (coarser === undefined) {
            return granularity;
        }
        granularity = coarser;
    }
}

const MAX_BUCKETS = 48;

/**
 * The buckets of the time axis, in the automatic granularity made coarser until the axis has at most 48 buckets. If
 * even the coarsest has more, the axis keeps the latest 48. Undefined when no sequence is dated.
 */
export function bucketAxisOf(rows: readonly RhydbRow[]): { buckets: string[]; granularity: Granularity } | undefined {
    const { from: start, to: end } = dateExtent(rows);
    if (start === undefined || end === undefined || start > end) {
        return undefined;
    }
    let resolved = autoGranularityFor(rows, start, end);
    let buckets = bucketsBetween(start, end, resolved);
    while (buckets.length > MAX_BUCKETS) {
        const coarser = coarserGranularity(resolved);
        if (coarser === undefined) {
            return { buckets: buckets.slice(-MAX_BUCKETS), granularity: resolved };
        }
        resolved = coarser;
        buckets = bucketsBetween(start, end, resolved);
    }
    return { buckets, granularity: resolved };
}

/**
 * The sequences per bucket, and those that no bucket holds: `undated` ones have no collection date, `imprecise` ones
 * a date range wider than one bucket, and `offAxis` ones a bucket outside the axis.
 */
export function countsPerBucket(
    rows: readonly RhydbRow[],
    buckets: readonly string[],
    granularity: Granularity,
): { counts: number[]; undated: number; imprecise: number; offAxis: number } {
    const index = new Map(buckets.map((bucket, position) => [bucket, position]));
    const counts = buckets.map(() => 0);
    let undated = 0;
    let imprecise = 0;
    let offAxis = 0;
    for (const row of rows) {
        const n = readCount(row);
        const lower = readOptionalText(row, COLUMNS.lower);
        if (lower === null) {
            undated += n;
            continue;
        }
        const bucket = bucketOfRange(lower, readOptionalText(row, COLUMNS.upper), granularity);
        if (bucket === undefined) {
            imprecise += n;
            continue;
        }
        const position = index.get(bucket);
        if (position === undefined) {
            offAxis += n;
            continue;
        }
        counts[position] += n;
    }
    return { counts, undated, imprecise, offAxis };
}

/** `countsPerBucket` with the empty buckets at either end of the axis removed. */
export function trimEmptyBuckets(rows: readonly RhydbRow[], axis: { buckets: string[]; granularity: Granularity }) {
    const totals = countsPerBucket(rows, axis.buckets, axis.granularity);
    const first = totals.counts.findIndex((n) => n > 0);
    if (first < 0) {
        return { ...axis, ...totals };
    }
    const end = totals.counts.findLastIndex((n) => n > 0) + 1;
    return { ...axis, ...totals, buckets: axis.buckets.slice(first, end), counts: totals.counts.slice(first, end) };
}

/** The key of the series that holds the parts beyond those a chart draws on their own. */
export const OTHER_SERIES = '(other)';

/**
 * The sequences per bucket of each part, on the axis that the rows span, for a chart that draws the first `shown`
 * parts as series of their own and the rest together as `OTHER_SERIES`. Residual parts are always series of their own,
 * after `OTHER_SERIES`. `classify` names the part of a row. Undefined where no row fits a bucket.
 */
export function seriesOverTime(
    rows: readonly RhydbRow[],
    parts: readonly { key: string; label: string; residual?: boolean }[],
    classify: (row: RhydbRow) => string,
    shown: number,
) {
    const axis = bucketAxisOf(rows);
    if (axis === undefined) {
        return undefined;
    }
    const trimmed = trimEmptyBuckets(rows, axis);
    if (trimmed.counts.every((n) => n === 0)) {
        return undefined;
    }
    const own = parts.filter((part) => part.residual !== true).slice(0, shown);
    const residual = parts.filter((part) => part.residual === true);
    const groups = new Map([...own, ...residual].map((part) => [part.key, [] as RhydbRow[]]));
    const other: RhydbRow[] = [];
    for (const row of rows) {
        (groups.get(classify(row)) ?? other).push(row);
    }
    const counts = (group: readonly RhydbRow[]) => countsPerBucket(group, trimmed.buckets, trimmed.granularity).counts;
    const seriesOf = ({ key, label }: { key: string; label: string }) => ({
        key,
        label,
        values: counts(groups.get(key) ?? []),
    });
    return {
        ...trimmed,
        series: [
            ...own.map(seriesOf),
            ...(other.length > 0 ? [{ key: OTHER_SERIES, label: OTHER_SERIES, values: counts(other) }] : []),
            ...residual.map(seriesOf),
        ],
    };
}

/**
 * A proportion per bucket: the sequences of `own` out of those of `all`, on the axis that `all` spans. Undefined where
 * no row of `all` fits a bucket.
 */
export function proportionOverTime(rows: { own: readonly RhydbRow[]; all: readonly RhydbRow[] }) {
    const axis = bucketAxisOf(rows.all);
    if (axis === undefined) {
        return undefined;
    }
    const trimmed = trimEmptyBuckets(rows.all, axis);
    if (trimmed.counts.every((n) => n === 0)) {
        return undefined;
    }
    const own = countsPerBucket(rows.own, trimmed.buckets, trimmed.granularity);
    return {
        ...trimmed,
        proportions: trimmed.buckets.map((_, index) => ({ own: own.counts[index], all: trimmed.counts[index] })),
    };
}
