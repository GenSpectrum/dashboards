/** The headline figures of a report: how many sequences, from how many countries, by how many submitting groups. */

import { placedCountryOf } from '../../domain/geography.ts';
import { COLUMNS } from '../queries/columns.ts';
import { readCount, readOptionalText, sumCounts, type RhydbRow } from '../transport/row.ts';

/**
 * Sequences per present-day country, from rows grouped by recorded country. Historical names count toward the
 * country of today; locations that name no country, such as an ocean, are left out.
 */
export function countryCounts(rows: readonly RhydbRow[]): Map<string, number> {
    const countries = new Map<string, number>();
    for (const row of rows) {
        const country = placedCountryOf(row[COLUMNS.country]);
        if (readCount(row) > 0 && country !== undefined) {
            countries.set(country, (countries.get(country) ?? 0) + readCount(row));
        }
    }
    return countries;
}

/** The number of distinct submitting groups, counted by group ID since a group can submit under several names. */
export function submittingGroupCount(rows: readonly RhydbRow[]): number {
    const ids = new Set<string>();
    for (const row of rows) {
        const id = readOptionalText(row, COLUMNS.group);
        if (readCount(row) > 0 && id !== null) {
            ids.add(id);
        }
    }
    return ids.size;
}

/**
 * The headline figures from the rows grouped by place and those grouped by submitting group. The sequence total
 * includes sequences without a place on the map.
 */
export function summaryOf(placeRows: readonly RhydbRow[], groupRows: readonly RhydbRow[]) {
    return {
        n: sumCounts(placeRows),
        countries: countryCounts(placeRows).size,
        groups: submittingGroupCount(groupRows),
    };
}

/**
 * When the earliest and the latest sequences were collected, from rows grouped by collection date range. Collection
 * dates are ranges, so each of the two is a range too: the earliest sequence was collected between `earliestFrom` and
 * `earliestTo`, the latest between `latestFrom` and `latestTo`.
 *
 * Rows without a lower bound are undated and left out; such a row can still carry the release date as its upper
 * bound. A dated row without an upper bound, or with one before its lower bound, makes the result null.
 */
export function collectionDatesOf(rows: readonly RhydbRow[]) {
    let dates: { earliestFrom: string; earliestTo: string; latestFrom: string; latestTo: string } | null = null;
    for (const row of rows) {
        const lower = readOptionalText(row, COLUMNS.lower);
        if (lower === null || readCount(row) <= 0) {
            continue;
        }
        const upper = readOptionalText(row, COLUMNS.upper);
        if (upper === null || upper < lower) {
            return null;
        }
        if (dates === null) {
            dates = { earliestFrom: lower, earliestTo: upper, latestFrom: lower, latestTo: upper };
            continue;
        }
        if (lower < dates.earliestFrom) dates.earliestFrom = lower;
        if (upper < dates.earliestTo) dates.earliestTo = upper;
        if (lower > dates.latestFrom) dates.latestFrom = lower;
        if (upper > dates.latestTo) dates.latestTo = upper;
    }
    return dates;
}
