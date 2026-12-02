/**
 * The values that a column holds, exactly as they were recorded. Filters need them to name every spelling of a
 * place or of an unassigned subtype.
 */

import { groupAcross, type TableFilter } from './builders.ts';
import { COLUMNS } from './columns.ts';
import { countryNamesOf } from '../../domain/countries.ts';
import { field, str } from '../transport/expression.ts';
import type { Relation } from '../transport/relation.ts';
import { readOptionalText, type RhydbRow } from '../transport/row.ts';

export function valuesQuery(tables: readonly string[], column: string, filter: TableFilter = () => undefined) {
    return groupAcross({ tables, filter, columns: [column] });
}

/** The province and state names recorded for one country, under any of its names. */
export function admin1ValuesQuery(tables: readonly string[], country: string): Relation {
    const names = countryNamesOf(country);
    return valuesQuery(tables, COLUMNS.admin1, () => field(COLUMNS.country).isIn(names.map(str)));
}

/** Each recorded pair of host name and host taxon. */
export function hostValuesQuery(tables: readonly string[]): Relation {
    return groupAcross({ tables, filter: () => undefined, columns: [COLUMNS.host, COLUMNS.hostTaxon] });
}

/** Each recorded pair of submitting group ID and group name. */
export function groupValuesQuery(tables: readonly string[]): Relation {
    return groupAcross({ tables, filter: () => undefined, columns: [COLUMNS.group, COLUMNS.groupName] });
}

export function valuesOf(rows: readonly RhydbRow[], column: string): (string | null)[] {
    return rows.map((row) => readOptionalText(row, column));
}
