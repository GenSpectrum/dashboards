/** Every year from the earliest to the latest recorded collection date, for the matrix's year filter. */

import { AGGREGATE, groupAcross } from './builders.ts';
import { COLUMNS } from './columns.ts';
import type { Relation } from '../transport/relation.ts';
import { readOptionalText, type RhydbRow } from '../transport/row.ts';

export function collectionYearRangeQuery(tables: readonly string[]): Relation {
    return groupAcross({
        tables,
        filter: () => undefined,
        columns: [],
        aggregates: {
            first: { op: AGGREGATE.min, column: COLUMNS.lower },
            last: { op: AGGREGATE.max, column: COLUMNS.lower },
        },
    });
}

export function collectionYearsOf(rows: readonly RhydbRow[]): string[] {
    const range = rows.at(0);
    if (range === undefined) {
        return [];
    }
    const first = readOptionalText(range, 'first');
    const last = readOptionalText(range, 'last');
    if (first === null || last === null) {
        return [];
    }
    const start = Number(first.slice(0, 4));
    const end = Number(last.slice(0, 4));
    return Array.from({ length: end - start + 1 }, (_, index) => String(start + index).padStart(4, '0'));
}
