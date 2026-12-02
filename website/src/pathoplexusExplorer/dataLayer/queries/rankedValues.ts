/**
 * The most frequent recorded values of a column, such as authors or affiliations, with the totals that the remaining
 * values add up to and the sequences without a value. Two queries keep the response small: the top values ranked and
 * limited in RhyDB, and the totals.
 */

import { groupAcross, type Selected } from './builders.ts';
import { field } from '../transport/expression.ts';
import { count, isNotNull, sum } from '../transport/functions.ts';
import type { Limited, Relation } from '../transport/relation.ts';
import { readCount, type RhydbRow } from '../transport/row.ts';

export function rankedValuesQuery({ tables, filter }: Selected, column: string, limit: number): Limited {
    return groupAcross({ tables, filter, columns: [column] })
        .filter(isNotNull(field(column)))
        .order(field('n').desc(), field(column))
        .limit(limit);
}

const RECORDED = 'recorded';

/** How many distinct values the column holds and how many sequences they have together, and the sequences without one. */
export function valueTotalsQuery({ tables, filter }: Selected, column: string): Relation {
    return groupAcross({ tables, filter, columns: [column] })
        .map({ [RECORDED]: isNotNull(field(column)) })
        .group({ values: count(), total: sum('n') }, [RECORDED]);
}

export type RankedValues = {
    rows: RhydbRow[];
    /** The distinct recorded values. */
    values: number;
    /** The sequences with a recorded value. */
    total: number;
    /** The sequences without one. */
    unrecorded: number;
};

export function rankedValuesOf(top: RhydbRow[], totals: readonly RhydbRow[]): RankedValues {
    const recorded = totals.find((row) => row[RECORDED] === true);
    const unrecorded = totals.find((row) => row[RECORDED] === false);
    return {
        rows: top,
        values: recorded === undefined ? 0 : readCount(recorded, 'values'),
        total: recorded === undefined ? 0 : readCount(recorded, 'total'),
        unrecorded: unrecorded === undefined ? 0 : readCount(unrecorded, 'total'),
    };
}
