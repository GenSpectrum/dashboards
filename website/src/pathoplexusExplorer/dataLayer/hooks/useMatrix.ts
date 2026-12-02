/** The queries of the matrix: its filters, its table, its timeline and the lookups that they need. */

import { useMemo } from 'react';

import { combineQueryResults, readQueryData, type Loadable } from './queryResult.ts';
import { useManyRows, useRows } from './rhydbQuery.ts';
import { namingLevels, type Pathogen } from '../../domain/subject.ts';
import { filterValues, type Filter } from '../analyses/crossTab.ts';
import { groupNamesOf, type Dimension, type ValuesLookup } from '../filters/dimensions.ts';
import { compileSelection, PATHOGEN_TABLES, PERIOD, type Selection } from '../filters/selection.ts';
import { accessionListQuery } from '../queries/accessionList.ts';
import { collectionYearRangeQuery, collectionYearsOf } from '../queries/collectionYears.ts';
import { admin1ValuesQuery, groupValuesQuery, hostValuesQuery, valuesQuery } from '../queries/columnValues.ts';
import { COLUMNS } from '../queries/columns.ts';
import { countsQuery } from '../queries/counts.ts';
import type { Queryable } from '../transport/relation.ts';
import { readOptionalText, type RhydbRow } from '../transport/row.ts';

const COLLECTION_YEAR_RANGE = collectionYearRangeQuery(PATHOGEN_TABLES);

export function useValuesLookup(
    pathogen: Pathogen | undefined,
    country: string | undefined,
    needsYearRange: boolean,
    /** Read the submitting groups' names only while one is selected. */
    needsGroups: boolean,
): Loadable<ValuesLookup> {
    const tables = PATHOGEN_TABLES;
    const countries = useRows(valuesQuery(tables, COLUMNS.country), 'Recorded countries');
    const hosts = useRows(hostValuesQuery(tables), 'Recorded hosts');
    const table = pathogen?.table;
    const levels = useMemo(() => (pathogen === undefined ? [] : namingLevels(pathogen)), [pathogen]);
    const subtypes = useManyRows(
        table === undefined ? [] : levels.map((level) => valuesQuery([table], level.column)),
        'Recorded subtypes',
    );
    // Read division spellings only for the selected country.
    const provinces = useRows(
        country === undefined ? undefined : admin1ValuesQuery(tables, country),
        'Recorded provinces',
    );
    const years = useRows(needsYearRange ? COLLECTION_YEAR_RANGE : undefined, 'Filters', collectionYearsOf);
    const groups = useRows(needsGroups ? groupValuesQuery(tables) : undefined, 'Filters', groupNamesOf);
    // Kept between renders, so that the queries compiled from the lookup are too.
    const lookup = useMemo(
        () =>
            readQueryData<ValuesLookup>(() =>
                countries.data === undefined ||
                hosts.data === undefined ||
                subtypes.data === undefined ||
                (country !== undefined && provinces.data === undefined) ||
                (needsYearRange && years.data === undefined) ||
                (needsGroups && groups.data === undefined)
                    ? undefined
                    : {
                          years: years.data,
                          countries: countries.data.map((row) => readOptionalText(row, COLUMNS.country)),
                          hosts: hosts.data.map((row) => ({
                              name: readOptionalText(row, COLUMNS.host),
                              taxon: readOptionalText(row, COLUMNS.hostTaxon),
                          })),
                          subtypes: Object.fromEntries(
                              levels.map((level, index) => [
                                  level.column,
                                  (subtypes.data?.[index] ?? []).map((row) => readOptionalText(row, level.column)),
                              ]),
                          ),
                          admin1Names: (provinces.data ?? []).map((row) => readOptionalText(row, COLUMNS.admin1)),
                          groups: groups.data,
                      },
            ),
        [
            countries.data,
            hosts.data,
            subtypes.data,
            provinces.data,
            years.data,
            groups.data,
            country,
            needsYearRange,
            needsGroups,
            levels,
        ],
    );
    return combineQueryResults(lookup.data, [countries, hosts, subtypes, provinces, years, groups, lookup]);
}

type MatrixInputs = {
    selection: Selection;
    dimensions: readonly Dimension[];
    tables: readonly string[];
    lookup: ValuesLookup | undefined;
};

/** A selection that keeps no table has no rows, and needs no query to say so. */
const NO_TABLES = 'no tables';
const NO_ROWS: RhydbRow[] = [];

function queryFor(
    options: MatrixInputs & { skip?: string; columns: readonly string[]; perTable?: boolean },
): Queryable | typeof NO_TABLES | undefined {
    const { selection, dimensions, tables, lookup, skip, columns, perTable } = options;
    if (lookup === undefined) {
        return undefined;
    }
    const compiled = compileSelection({ selection, dimensions, tables, lookup, skip });
    return compiled.tables.length === 0
        ? NO_TABLES
        : // The timeline groups by the collection date range, which is tens of thousands of distinct values,
          // so short aliases keep large grouped responses compact.
          countsQuery(compiled, columns, { perTable, compact: true });
}

export function useFilters(inputs: MatrixInputs): Loadable<Filter[]> {
    const { dimensions } = inputs;
    const queries = dimensions.map((dimension) =>
        queryFor({ ...inputs, skip: dimension.id, columns: dimension.columns, perTable: dimension.perTable }),
    );
    const result = useManyRows(
        queries.map((query) => (query === NO_TABLES ? undefined : query)),
        'Filters',
    );
    const data =
        result.data === undefined || queries.some((query) => query === undefined)
            ? undefined
            : dimensions.map((dimension, index) => filterValues(dimension, result.data?.[index] ?? NO_ROWS));
    return combineQueryResults(data, [result]);
}

export function useCrossRows(
    inputs: MatrixInputs & { rowDimension: Dimension; columnDimension: Dimension },
): Loadable<RhydbRow[]> {
    const { rowDimension, columnDimension } = inputs;
    const columns = [...new Set([...rowDimension.columns, ...columnDimension.columns])];
    const query = queryFor({
        ...inputs,
        columns,
        perTable: rowDimension.perTable === true || columnDimension.perTable === true,
    });
    return useRowsOf(query, 'Cross-tab');
}

function useRowsOf(query: Queryable | typeof NO_TABLES | undefined, label: string): Loadable<RhydbRow[]> {
    const result = useRows(query === NO_TABLES ? undefined : query, label);
    return combineQueryResults(query === NO_TABLES ? NO_ROWS : result.data, [result]);
}

/** Read accessions on demand because the query can return the entire selection. */
export function matrixAccessionListQuery(inputs: MatrixInputs): Queryable | undefined {
    const { selection, dimensions, tables, lookup } = inputs;
    if (lookup === undefined) {
        return undefined;
    }
    const compiled = compileSelection({ selection, dimensions, tables, lookup });
    return compiled.tables.length === 0 ? undefined : accessionListQuery(compiled.tables, compiled.filter);
}

export function useTimelineRows(inputs: MatrixInputs): Loadable<RhydbRow[]> {
    return useRowsOf(queryFor({ ...inputs, skip: PERIOD, columns: [COLUMNS.lower, COLUMNS.upper] }), 'Timeline');
}
