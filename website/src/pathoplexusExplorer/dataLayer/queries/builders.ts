/** The building blocks that every query in this folder is made of. */

import { CURRENT_VERSION } from './columns.ts';
import { field, str, type Expr } from '../transport/expression.ts';
import { count, countOf, max, min, sum } from '../transport/functions.ts';
import { table, unionall, type Relation } from '../transport/relation.ts';
import { RhydbRowError, type RhydbRow } from '../transport/row.ts';

/** The rows a query keeps from each pathogen table. A table can need its own filter, such as a subtype column. */
export type TableFilter = (table: string) => Expr | undefined;

/** The pathogen tables a query covers and the rows it keeps from each. */
export type Selected = { tables: readonly string[]; filter: TableFilter };

export const ORGANISM = 'organism';

export const AGGREGATE = { count: 'count', countOf: 'countOf', min: 'min', max: 'max' } as const;

export type Aggregate =
    | { op: typeof AGGREGATE.count }
    | { op: typeof AGGREGATE.countOf | typeof AGGREGATE.min | typeof AGGREGATE.max; column: string };

export type Aggregates = Readonly<Record<string, Aggregate>>;

const COUNT: Aggregates = { n: { op: AGGREGATE.count } };

const aggregateFunctions = { countOf, min, max };

function aggregateExpr(aggregate: Aggregate): Expr {
    return aggregate.op === AGGREGATE.count ? count() : aggregateFunctions[aggregate.op](aggregate.column);
}

/** Per-table counts and sums add up. Date bounds keep the original minimum or maximum. */
function combineExpr(name: string, { op }: Aggregate): Expr {
    return op === 'min' || op === 'max' ? aggregateFunctions[op](name) : sum(name);
}

/** Apply the current-version filter to every table that a query uses. */
export function sequences(tableName: string, filter?: TableFilter): Relation {
    return table(tableName).filter(CURRENT_VERSION).filter(filter?.(tableName));
}

export function groupAcross(options: {
    tables: readonly string[];
    filter: TableFilter;
    columns: readonly string[];
    aggregates?: Aggregates;
    perTable?: boolean;
    /** Use short aliases for grouping columns to reduce the size of NDJSON responses. */
    compact?: boolean;
}): Relation {
    const { tables, filter, columns, aggregates = COUNT, perTable = false, compact = false } = options;
    const aggregateNames = Object.keys(aggregates);
    const aggregateExprs = Object.fromEntries(
        Object.entries(aggregates).map(([name, aggregate]) => [name, aggregateExpr(aggregate)]),
    );
    const parts = tables.map((name) => {
        const grouped = sequences(name, filter).group(aggregateExprs, columns);
        return perTable ? grouped.map({ [ORGANISM]: str(name) }) : grouped;
    });
    let grouped = unionall(parts);
    if (tables.length > 1 && !perTable) {
        const totals = Object.fromEntries(
            Object.entries(aggregates).map(([name, aggregate]) => [name, combineExpr(name, aggregate)]),
        );
        grouped = grouped.group(totals, columns);
    }
    return compact
        ? compactly(grouped, { rename: perTable ? [...columns, ORGANISM] : columns, keep: aggregateNames })
        : grouped;
}

/** Shorten names only in the response sent over HTTP. Aggregation uses the schema's column names. */
export function compactly(
    relation: Relation,
    { rename, keep }: { rename: readonly string[]; keep: readonly string[] },
): Relation {
    if (rename.length === 0) {
        return relation;
    }
    const columns = Object.fromEntries(rename.map((name, index) => [name === ORGANISM ? 'o' : `c${index}`, name]));
    const aliases = Object.fromEntries(Object.entries(columns).map(([alias, name]) => [alias, field(name)]));
    const fields = [...Object.entries(columns), ...keep.map((name) => [name, name])];
    return {
        ...relation.map(aliases).project([...Object.keys(aliases), ...keep]),
        decode: (rows) =>
            rows.map((row) => {
                const decoded: RhydbRow = {};
                for (const [alias, name] of fields) {
                    const value = row[alias];
                    if (value === undefined) {
                        throw new RhydbRowError(name, 'missing from the response');
                    }
                    if (name === 'n' && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) {
                        throw new RhydbRowError(name, 'expected a nonnegative sequence count');
                    }
                    decoded[name] = value;
                }
                return decoded;
            }),
    };
}
