/**
 * The matrix table: sequences counted by one dimension down the rows and another across the columns. Only the
 * largest rows and columns are shown; the rest are folded into an "Other" row and column.
 */

import { compareNames } from '../../domain/text.ts';
import { labelOf, NOTHING, type Dimension } from '../filters/dimensions.ts';
import { readCount, type RhydbRow } from '../transport/row.ts';

/** The key of the row or column that holds the values beyond those shown. Keys outside recorded values cannot clash. */
export const OTHER = '\u0001';

/** The sort key of the total column. */
export const TOTAL = '\u0002';

/** The sort key of the row labels. */
export const ROW_LABELS = '\u0003';

/** `column` is the key of a column, `TOTAL` or `ROW_LABELS`. */
export type Sort = { column: string; descending: boolean };

/** One row or column of the table. */
export type Axis = {
    key: string;
    label: string;
    total: number;
    /** For the "Other" row or column: how many values it holds. */
    foldedValues?: number;
};

export type CrossTab = {
    rows: Axis[];
    columns: Axis[];
    /** The sequence count of each cell, by row key and then by column key. */
    cells: Map<string, Map<string, number>>;
    total: number;
};

export const SHOWN_ROWS = 18;
export const SHOWN_COLUMNS = 14;

export const MAX_SHOWN = 200;

/** A number of shown rows or columns, made whole and kept between 1 and `MAX_SHOWN`. */
export function clampShown(value: number): number {
    return Math.min(MAX_SHOWN, Math.max(1, Math.floor(value)));
}

type CompareAxis = (a: Axis, b: Axis) => number;

/**
 * The shown rows or columns of one dimension, ordered by `compare`, by the dimension's own order, or by count, with
 * "Other" for the rest.
 */
function axisOf(
    totals: Map<string, number>,
    dimension: Dimension,
    rows: readonly RhydbRow[],
    limit: number,
    compare?: CompareAxis,
): Axis[] {
    const labels = new Map<string, string>();
    if (dimension.labelFromRow !== undefined) {
        for (const row of rows) {
            const label = dimension.labelFromRow(row);
            if (label !== undefined) {
                labels.set(dimension.valueOf(row), label);
            }
        }
    }
    const entries = Array.from(totals, ([key, total]) => ({
        key,
        total,
        label: labels.get(key) ?? labelOf(dimension, key),
    }));
    // The sequences without a value are never folded into Other, and come last, as in the reports.
    const isUnknown = (key: string) => isUnknownValue(dimension, key);
    const values = entries.filter((entry) => !isUnknown(entry.key));
    const unknown = entries.filter((entry) => isUnknown(entry.key));
    const order = dimension.order;
    const byLabel: CompareAxis = (a, b) => compareNames(a.label, b.label);
    const ranked: CompareAxis = order === undefined ? (a, b) => b.total - a.total : (a, b) => order(a.key, b.key);
    values.sort((a, b) => (compare ?? ranked)(a, b) || byLabel(a, b));
    const kept = values.slice(0, limit);
    if (dimension.fromTheEnd === true && compare === undefined) {
        kept.reverse();
    }
    const rest = values.slice(limit);
    if (rest.length > 0) {
        const other = {
            key: OTHER,
            label: 'Other',
            total: rest.reduce((sum, entry) => sum + entry.total, 0),
            foldedValues: rest.length,
        };
        if (dimension.fromTheEnd === true && compare === undefined) {
            kept.unshift(other);
        } else {
            kept.push(other);
        }
    }
    return [...kept, ...unknown];
}

function increment(counts: Map<string, number>, key: string, n: number) {
    counts.set(key, (counts.get(key) ?? 0) + n);
}

function addCell(cells: CrossTab['cells'], row: string, column: string, n: number) {
    let counts = cells.get(row);
    if (counts === undefined) {
        counts = new Map();
        cells.set(row, counts);
    }
    increment(counts, column, n);
}

/** The table from rows grouped by the columns of both dimensions. */
export function crossTabOf(options: {
    rows: readonly RhydbRow[];
    rowDimension: Dimension;
    columnDimension: Dimension;
    shownRows?: number;
    shownColumns?: number;
    sort?: Sort;
}): CrossTab {
    const { rows, rowDimension, columnDimension, shownRows = SHOWN_ROWS, shownColumns = SHOWN_COLUMNS, sort } = options;
    const rowTotals = new Map<string, number>();
    const columnTotals = new Map<string, number>();
    const cells: CrossTab['cells'] = new Map();
    let total = 0;
    for (const row of rows) {
        const n = readCount(row);
        if (n === 0) {
            continue;
        }
        const rowKey = rowDimension.valueOf(row);
        const columnKey = columnDimension.valueOf(row);
        increment(rowTotals, rowKey, n);
        increment(columnTotals, columnKey, n);
        addCell(cells, rowKey, columnKey, n);
        total += n;
    }
    const columns = axisOf(columnTotals, columnDimension, rows, shownColumns);
    const columnKeys = new Set(columns.map((entry) => entry.key));
    // Fold hidden columns before sorting, so a sort by Other uses its displayed count.
    if (columnTotals.size > shownColumns) {
        for (const counts of cells.values()) {
            for (const [column, n] of counts) {
                if (!columnKeys.has(column)) {
                    increment(counts, OTHER, n);
                    counts.delete(column);
                }
            }
        }
    }
    const visibleRows = axisOf(rowTotals, rowDimension, rows, shownRows, compareRows(sort, columnKeys, cells));
    const rowKeys = new Set(visibleRows.map((row) => row.key));
    for (const [key, counts] of cells) {
        if (!rowKeys.has(key)) {
            for (const [column, n] of counts) {
                addCell(cells, OTHER, column, n);
            }
            cells.delete(key);
        }
    }
    return { rows: visibleRows, columns, cells, total };
}

/** The row order of a sort. Columns sort by sequence count whatever the measure shown. */
function compareRows(
    sort: Sort | undefined,
    columnKeys: Set<string>,
    cells: CrossTab['cells'],
): CompareAxis | undefined {
    if (sort === undefined) {
        return undefined;
    }
    const { column, descending } = sort;
    const direction = descending ? -1 : 1;
    if (column === ROW_LABELS) {
        return (a, b) => direction * compareNames(a.label, b.label);
    }
    if (column === TOTAL) {
        return (a, b) => direction * (a.total - b.total);
    }
    if (!columnKeys.has(column)) {
        return undefined;
    }
    const count = (row: Axis) => cells.get(row.key)?.get(column) ?? 0;
    return (a, b) => direction * (count(a) - count(b));
}

/** Whether the table shows the column that a sort names. */
export function showsSortColumn(table: CrossTab, sort: Sort): boolean {
    return (
        sort.column === TOTAL ||
        sort.column === ROW_LABELS ||
        table.columns.some((column) => column.key === sort.column)
    );
}

/**
 * The sort after a click on a column header: a count column sorts descending first, the row labels ascending, and a
 * third click removes the sort.
 */
export function nextSort(sort: Sort | undefined, column: string): Sort | undefined {
    const first = column !== ROW_LABELS;
    if (sort?.column !== column) {
        return { column, descending: first };
    }
    return sort.descending === first ? { column, descending: !first } : undefined;
}

export const MEASURE = {
    count: 'count',
    row: 'row',
    column: 'column',
    all: 'all',
} as const;
export type Measure = (typeof MEASURE)[keyof typeof MEASURE];

export const MEASURES: readonly { id: Measure; label: string; hint: string }[] = [
    { id: MEASURE.count, label: 'Sequences', hint: 'How many sequences fall in the row and the column' },
    { id: MEASURE.row, label: '% of row', hint: "Each cell as a proportion of its row's sequences" },
    { id: MEASURE.column, label: '% of column', hint: "Each cell as a proportion of its column's sequences" },
    { id: MEASURE.all, label: '% of table', hint: 'Each cell as a proportion of the whole selection' },
];

/**
 * What a cell shows under a measure: its sequence count, or that count as a proportion of `outOf`, the sequences of
 * its row, its column or the whole table.
 */
export function cellValue(
    table: CrossTab,
    row: Axis,
    column: Axis,
    measure: Measure,
): { value: number; count: number; outOf: number } {
    const count = table.cells.get(row.key)?.get(column.key) ?? 0;
    const outOf = measure === MEASURE.row ? row.total : measure === MEASURE.column ? column.total : table.total;
    if (measure === MEASURE.count) {
        return { value: count, count, outOf: table.total };
    }
    return { value: outOf === 0 ? 0 : count / outOf, count, outOf };
}

/** Whether a value of a dimension stands for the sequences without one. */
export function isUnknownValue(dimension: Dimension, value: string): boolean {
    return value === NOTHING || value === dimension.unknown;
}

export type FilterValue = { value: string; label: string; n: number; depth: number };

/** A filter of the matrix: its values with the sequences of each, and the sequences that it counts. */
export type Filter = { dimension: Dimension; values: FilterValue[]; total: number };

/**
 * The values of a filter, from rows grouped by its dimension's columns under the other filters, those of the sequences
 * without one last. A sequence counts toward every value of an overlapping dimension that it belongs to.
 */
export function filterValues(dimension: Dimension, rows: readonly RhydbRow[]): Filter {
    const totals = new Map<string, number>();
    const labels = new Map<string, string>();
    let total = 0;
    for (const row of rows) {
        const n = readCount(row);
        if (n === 0) {
            continue;
        }
        // An entry contributes to every overlapping group it belongs to.
        for (const value of dimension.valuesOf?.(row) ?? [dimension.valueOf(row)]) {
            totals.set(value, (totals.get(value) ?? 0) + n);
            const label = dimension.labelFromRow?.(row);
            if (label !== undefined) {
                labels.set(value, label);
            }
        }
        total += n;
    }
    const values = [...totals.entries()].map(([value, n]) => ({
        value,
        label: labels.get(value) ?? labelOf(dimension, value),
        depth: dimension.depthOf?.(value) ?? 0,
        n,
    }));
    const order = dimension.order;
    const unknown = (entry: FilterValue) => Number(isUnknownValue(dimension, entry.value));
    values.sort(
        (a, b) =>
            unknown(a) - unknown(b) ||
            (order === undefined ? b.n - a.n : order(a.value, b.value)) ||
            compareNames(a.label, b.label),
    );
    return { dimension, values, total };
}

/** The values that a filter lists before it is expanded: the first `shown`, and those of the sequences without one. */
export function firstValues(filter: Filter, shown: number): FilterValue[] {
    return filter.values.filter((entry, index) => index < shown || isUnknownValue(filter.dimension, entry.value));
}

/**
 * The values that a filter lists: those of `firstValues`, or all of them when expanded, and always the chosen ones,
 * also those that no sequence has under the other filters (`unlisted`). Those of the sequences without one come last.
 */
export function listedValues(options: {
    filter: Filter;
    chosen: readonly string[];
    shown: number;
    expanded: boolean;
    unlisted: (value: string) => FilterValue;
}): FilterValue[] {
    const { filter, chosen, shown, expanded, unlisted } = options;
    const listed = expanded ? filter.values : firstValues(filter, shown);
    const missing = chosen
        .filter((value) => !listed.some((entry) => entry.value === value))
        .map((value) => filter.values.find((entry) => entry.value === value) ?? unlisted(value));
    const all = [...listed, ...missing];
    const unknown = (entry: FilterValue) => isUnknownValue(filter.dimension, entry.value);
    return [...all.filter((entry) => !unknown(entry)), ...all.filter(unknown)];
}
