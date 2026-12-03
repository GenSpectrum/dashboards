import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useConnection } from './connection.tsx';
import { combineQueryResults } from './queryResult.ts';
import { textOf, type Connection } from '../transport/connection.ts';
import type { Queryable } from '../transport/relation.ts';
import type { RhydbRow } from '../transport/row.ts';

/**
 * Key the cache by instance and query text, so identical queries are shared. The text names every column, so it also
 * determines how a query that decodes its rows decodes them.
 */
function rowsOptions<T = RhydbRow[]>(
    connection: Connection,
    query: Queryable | string | undefined,
    label: string,
    select?: (rows: RhydbRow[]) => T,
) {
    return {
        queryKey: [
            'rhydb',
            ...connection.key,
            query === undefined ? '' : textOf(query),
            typeof query === 'object' && query.decode !== undefined,
        ],
        queryFn: async ({ signal }: { signal: AbortSignal }) =>
            (await connection.query(query ?? '', label, { signal })).rows,
        select,
        enabled: query !== undefined,
    };
}

/** The rows of a query, under the column names that it asked for. Nothing is sent while the query is undefined. */
export function useRows<T = RhydbRow[]>(
    query: Queryable | string | undefined,
    label: string,
    select?: (rows: RhydbRow[]) => T,
): UseQueryResult<T> {
    const connection = useConnection();
    return useQuery(rowsOptions(connection, query, label, select));
}

type RowsResult = { data: (RhydbRow[] | undefined)[] | undefined; isLoading: boolean; error: Error | null };

/**
 * Wait for every enabled query. Disabled queries can remain undefined. Without a list, the queries are not known yet,
 * as while the scope that they are built from resolves, and there is no data.
 */
export function useManyRows(
    queries: readonly (Queryable | string | undefined)[] | undefined,
    label: string,
): RowsResult {
    const connection = useConnection();
    const asked = (queries ?? []).map((query) => query !== undefined);
    return useQueries({
        queries: (queries ?? []).map((query) => rowsOptions(connection, query, label)),
        combine: (results) =>
            combineQueryResults(
                queries !== undefined && results.every((result, index) => !asked[index] || result.data !== undefined)
                    ? results.map((result, index) => (asked[index] ? result.data : undefined))
                    : undefined,
                results,
            ),
    });
}
