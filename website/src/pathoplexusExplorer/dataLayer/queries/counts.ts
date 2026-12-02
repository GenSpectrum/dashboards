/**
 * The sequences of a selection, grouped by some columns and counted: the query behind most figures of the reports
 * and the matrix. Figures that always group by the same columns have a named query here.
 */

import { groupAcross, type Selected } from './builders.ts';
import { COLUMNS } from './columns.ts';
import type { Place } from '../../domain/geography.ts';
import type { Relation } from '../transport/relation.ts';
import type { RhydbRow } from '../transport/row.ts';

/** A proportion's numerator and denominator, grouped by the same columns. */
export type ProportionRows = { own: readonly RhydbRow[]; all: readonly RhydbRow[] };

export function countsQuery(
    { tables, filter }: Selected,
    columns: readonly string[],
    options: { perTable?: boolean; compact?: boolean } = {},
): Relation {
    return groupAcross({ tables, filter, columns, ...options });
}

/** How many sequences the selection holds, in a single row. */
export function totalCountQuery(selected: Selected): Relation {
    return countsQuery(selected, []);
}

/** Sequences per recorded country. */
export function countryCountsQuery(selected: Selected): Relation {
    return countsQuery(selected, [COLUMNS.country]);
}

/** The columns of the places one level below `where`: provinces and states within a country, countries otherwise. */
export function placeColumns(where: Place): string[] {
    return where.level === 'country' || where.level === 'admin1'
        ? [COLUMNS.country, COLUMNS.admin1]
        : [COLUMNS.country];
}

/** Sequences per recorded place one level below `where`: the map, the area ranking and the country count. */
export function placeCountsQuery(where: Place, selected: Selected): Relation {
    return countsQuery(selected, placeColumns(where));
}

/** Sequences per pair of host name and host taxon. */
export function hostCountsQuery(selected: Selected): Relation {
    return countsQuery(selected, [COLUMNS.host, COLUMNS.hostTaxon]);
}

/** Sequences per submitting group, with the name that each group submitted under. */
export function submittingGroupCountsQuery(selected: Selected): Relation {
    return countsQuery(selected, [COLUMNS.group, COLUMNS.groupName]);
}

/**
 * Sequences per collection date range and the given columns, for the charts over time. A selection can hold tens of
 * thousands of distinct date ranges, so the response uses short aliases.
 */
export function datedCountsQuery(selected: Selected, columns: readonly string[], perTable: boolean): Relation {
    return countsQuery(selected, [...columns, COLUMNS.lower, COLUMNS.upper], { perTable, compact: true });
}
