import { describe, expect, test } from 'vitest';

import {
    cellValue,
    crossTabOf,
    filterValues,
    firstValues,
    listedValues,
    MEASURE,
    nextSort,
    OTHER,
    ROW_LABELS,
    showsSortColumn,
    TOTAL,
} from './crossTab.ts';
import { CATALOG } from '../../domain/catalog.ts';
import { defined } from '../../test/defined.fixture.ts';
import { dimensionById, dimensionsFor, NOTHING } from '../filters/dimensions.ts';
import { COLUMNS } from '../queries/columns.ts';
import type { RhydbRow } from '../transport/row.ts';

const DIMENSIONS = dimensionsFor({ catalog: CATALOG, tables: ['mpox'] });
const country = defined(dimensionById(DIMENSIONS, 'country'), 'the country dimension');
const host = defined(dimensionById(DIMENSIONS, 'host'), 'the host dimension');

function row(name: string | null, hostName: string | null, n: number): RhydbRow {
    return { [COLUMNS.country]: name, [COLUMNS.host]: hostName, [COLUMNS.hostTaxon]: null, n };
}

describe('a cross-tab', () => {
    const table = crossTabOf({
        rows: [
            row('Brazil', 'Homo sapiens', 10),
            row('Brazil', 'Aedes aegypti', 4),
            row('India', 'Homo sapiens', 6),
            row(null, null, 2),
        ],
        rowDimension: country,
        columnDimension: host,
    });

    test('counts every sequence it was given', () => {
        expect(table.total).toBe(22);
    });

    test('lists the values of each dimension, largest first', () => {
        expect(table.rows.map((entry) => entry.label)).toEqual(['Brazil', 'India', 'Unknown']);
    });

    test('puts the host groups in the order that a report lists them', () => {
        expect(table.columns.map((entry) => entry.label)).toEqual(['Human', 'Arthropod', 'Unknown host']);
    });

    test('holds the sequences that fall in both the row and the column', () => {
        const brazil = defined(table.rows[0], 'the Brazil row');
        const human = defined(table.columns[0], 'the human column');
        expect(cellValue(table, brazil, human, MEASURE.count).count).toBe(10);
    });

    test('counts a sequence that records no country, rather than dropping it', () => {
        const unrecorded = defined(
            table.rows.find((entry) => entry.key === NOTHING),
            'the row for the sequences recording no country',
        );
        expect(unrecorded.total).toBe(2);
    });

    test('shows a cell as a proportion of its row, its column or the whole selection', () => {
        const brazil = defined(table.rows[0], 'the Brazil row');
        const human = defined(table.columns[0], 'the human column');
        expect(cellValue(table, brazil, human, MEASURE.row)).toMatchObject({ value: 10 / 14, outOf: 14 });
        expect(cellValue(table, brazil, human, MEASURE.column)).toMatchObject({ value: 10 / 16, outOf: 16 });
        expect(cellValue(table, brazil, human, MEASURE.all)).toMatchObject({ value: 10 / 22, outOf: 22 });
    });
});

test('keeps distinct cells when a recorded dimension value contains a separator', () => {
    const first = 'A\u001fB';
    const second = 'B\u001fC';
    const rows = [
        { row: first, column: 'C', n: 3 },
        { row: 'A', column: second, n: 5 },
    ];
    const table = crossTabOf({
        rows,
        rowDimension: { ...country, valueOf: (row) => String(row.row) },
        columnDimension: { ...country, valueOf: (row) => String(row.column) },
    });
    expect(table.cells.get(first)?.get('C')).toBe(3);
    expect(table.cells.get('A')?.get(second)).toBe(5);
    expect(table.cells.get('A')?.get('C')).toBeUndefined();
});

describe('a cross-tab larger than the table can show', () => {
    const countries = [
        'Argentina',
        'Australia',
        'Austria',
        'Belgium',
        'Brazil',
        'Canada',
        'Chile',
        'China',
        'Colombia',
        'Denmark',
        'Egypt',
        'Finland',
        'France',
        'Germany',
        'Ghana',
        'India',
        'Italy',
        'Japan',
        'Kenya',
        'Mexico',
        'Nigeria',
        'Norway',
        'Peru',
        'Spain',
        'Uganda',
    ];
    const many = countries.map((name, index) => row(name, 'Homo sapiens', 25 - index));
    const table = crossTabOf({ rows: many, rowDimension: country, columnDimension: host, shownRows: 5 });

    test('gathers the rest into one row rather than dropping them', () => {
        expect(table.rows.length).toBe(6);
        expect(table.rows.at(-1)).toMatchObject({ key: OTHER, foldedValues: 20 });
    });

    test('still adds up to every sequence it was given', () => {
        const total = table.rows.reduce((sum, entry) => sum + entry.total, 0);
        expect(total).toBe(table.total);
        expect(table.total).toBe(many.reduce((sum, entry) => sum + Number(entry.n), 0));
    });
});

describe('ordering the rows by a column', () => {
    const rows = [
        row('Brazil', 'Homo sapiens', 10),
        row('Brazil', 'Aedes aegypti', 1),
        row('India', 'Homo sapiens', 2),
        row('India', 'Aedes aegypti', 7),
        row('Kenya', 'Aedes aegypti', 3),
    ];
    const ordered = (sort: { column: string; descending: boolean } | undefined) =>
        crossTabOf({ rows, rowDimension: country, columnDimension: host, sort }).rows.map((entry) => entry.label);

    test('without a column, the rows are in the order that the dimension has', () => {
        expect(ordered(undefined)).toEqual(['Brazil', 'India', 'Kenya']);
    });

    test('by a column, largest first and smallest first', () => {
        expect(ordered({ column: 'vector', descending: true })).toEqual(['India', 'Kenya', 'Brazil']);
        expect(ordered({ column: 'vector', descending: false })).toEqual(['Brazil', 'Kenya', 'India']);
    });

    test('by the names of the rows, which is the leftmost column', () => {
        expect(ordered({ column: ROW_LABELS, descending: false })).toEqual(['Brazil', 'India', 'Kenya']);
        expect(ordered({ column: ROW_LABELS, descending: true })).toEqual(['Kenya', 'India', 'Brazil']);
    });

    test('by the total, which is the whole row', () => {
        expect(ordered({ column: TOTAL, descending: false })).toEqual(['Kenya', 'India', 'Brazil']);
    });

    test('a column that the table has not got leaves the order alone', () => {
        expect(ordered({ column: 'nothing-like-it', descending: false })).toEqual(['Brazil', 'India', 'Kenya']);
    });

    test('the rows kept are the ones that the ordering puts first', () => {
        const table = crossTabOf({
            rows,
            rowDimension: country,
            columnDimension: host,
            shownRows: 1,
            sort: { column: 'vector', descending: true },
        });
        expect(table.rows.map((entry) => entry.label)).toEqual(['India', 'Other']);
        expect(table.rows.reduce((sum, entry) => sum + entry.total, 0)).toBe(23);
    });

    test('the rows left out follow the rows kept, also on an axis that keeps its last values', () => {
        const fromTheEnd = { ...country, fromTheEnd: true };
        const kept = (sort?: { column: string; descending: boolean }) =>
            crossTabOf({ rows, rowDimension: fromTheEnd, columnDimension: host, shownRows: 1, sort }).rows.map(
                (entry) => entry.label,
            );
        expect(kept()).toEqual(['Other', 'Brazil']);
        expect(kept({ column: TOTAL, descending: true })).toEqual(['Brazil', 'Other']);
    });
});

test('a column of numbers is sorted largest first, then smallest first, then not at all', () => {
    const first = nextSort(undefined, 'Brazil');
    expect(first).toEqual({ column: 'Brazil', descending: true });
    const second = nextSort(first, 'Brazil');
    expect(second).toEqual({ column: 'Brazil', descending: false });
    expect(nextSort(second, 'Brazil')).toBeUndefined();
    expect(nextSort(second, 'India')).toEqual({ column: 'India', descending: true });
});

test('the column of names is sorted A to Z first, since that is how a name is looked up', () => {
    const first = nextSort(undefined, ROW_LABELS);
    expect(first).toEqual({ column: ROW_LABELS, descending: false });
    const second = nextSort(first, ROW_LABELS);
    expect(second).toEqual({ column: ROW_LABELS, descending: true });
    expect(nextSort(second, ROW_LABELS)).toBeUndefined();
});

test('rows and columns with the same totals are ordered by label, whatever order the rows came in', () => {
    const dimensions = dimensionsFor({ catalog: CATALOG, tables: ['rsv_a', 'rsv_b'] });
    const country = defined(dimensionById(dimensions, 'country'), 'the country dimension');
    const pathogen = defined(dimensionById(dimensions, 'pathogen'), 'the pathogen dimension');
    const rows = [
        { [COLUMNS.country]: 'Kenya', organism: 'rsv_b', n: 4 },
        { [COLUMNS.country]: 'Brazil', organism: 'rsv_a', n: 4 },
    ];
    const order = (ordered: typeof rows) => {
        const table = crossTabOf({ rows: ordered, rowDimension: country, columnDimension: pathogen });
        return [table.rows.map((row) => row.label), table.columns.map((column) => column.label)];
    };
    expect(order(rows)).toEqual([
        ['Brazil', 'Kenya'],
        ['RSV-A', 'RSV-B'],
    ]);
    expect(order([...rows].reverse())).toEqual(order(rows));
});

test('a sort is on a column that the table shows, its labels or its totals', () => {
    const table = crossTabOf({
        rows: [row('Brazil', 'Homo sapiens', 10)],
        rowDimension: country,
        columnDimension: host,
    });
    const shown = table.columns[0].key;
    expect(showsSortColumn(table, { column: shown, descending: true })).toBe(true);
    expect(showsSortColumn(table, { column: TOTAL, descending: true })).toBe(true);
    expect(showsSortColumn(table, { column: ROW_LABELS, descending: false })).toBe(true);
    expect(showsSortColumn(table, { column: 'Atlantis', descending: true })).toBe(false);
});

test('the sequences without a value are a row of their own after the others, never folded into Other', () => {
    const rows = [
        row(null, 'Homo sapiens', 50),
        row('Brazil', 'Homo sapiens', 10),
        row('India', 'Homo sapiens', 6),
        row('Kenya', 'Homo sapiens', 2),
    ];
    const table = crossTabOf({ rows, rowDimension: country, columnDimension: host, shownRows: 1 });
    expect(table.rows.map((entry) => entry.key)).toEqual(['Brazil', OTHER, NOTHING]);
});

describe('the values of a filter', () => {
    test('add up the sequences of each value, the most frequent first, ties by name', () => {
        const filter = filterValues(country, [
            row('India', null, 3),
            row('Brazil', null, 3),
            row('Zaire', null, 2),
            row('Democratic Republic of the Congo', null, 2),
            row('Kenya', null, 0),
        ]);
        expect(filter.values.map(({ value, n }) => [value, n])).toEqual([
            ['Democratic Republic of the Congo', 4],
            ['Brazil', 3],
            ['India', 3],
        ]);
        expect(filter.total).toBe(10);
    });

    test('count a sequence toward every overlapping value that it belongs to, and the total once', () => {
        const overlapping = { ...country, valuesOf: () => ['a', 'b'], labelOf: (value: string) => value };
        const filter = filterValues(overlapping, [row('Brazil', null, 3)]);
        expect(filter.values.map(({ value, n }) => [value, n])).toEqual([
            ['a', 3],
            ['b', 3],
        ]);
        expect(filter.total).toBe(3);
    });

    test('list the sequences without a value last, and before the filter is expanded too', () => {
        const filter = filterValues(country, [
            row(null, null, 50),
            row('Brazil', null, 3),
            row('India', null, 2),
            row('Kenya', null, 1),
        ]);
        expect(filter.values.map(({ value }) => value)).toEqual(['Brazil', 'India', 'Kenya', NOTHING]);
        expect(firstValues(filter, 2).map(({ value }) => value)).toEqual(['Brazil', 'India', NOTHING]);
        expect(firstValues(filter, 3)).toEqual(filter.values);
    });

    test('list the chosen values that are not among the first, before those of the sequences without a value', () => {
        const filter = filterValues(country, [row(null, null, 50), row('Brazil', null, 3), row('India', null, 2)]);
        const listed = (chosen: string[], expanded = false) =>
            listedValues({
                filter,
                chosen,
                shown: 1,
                expanded,
                unlisted: (value) => ({ value, label: value, n: 0, depth: 0 }),
            }).map(({ value, n }) => [value, n]);
        expect(listed([])).toEqual([
            ['Brazil', 3],
            [NOTHING, 50],
        ]);
        expect(listed(['India', 'Peru'])).toEqual([
            ['Brazil', 3],
            ['India', 2],
            ['Peru', 0],
            [NOTHING, 50],
        ]);
        expect(listed(['India'], true)).toEqual([
            ['Brazil', 3],
            ['India', 2],
            [NOTHING, 50],
        ]);
    });

    test('follow the order of an ordered dimension', () => {
        const ordered = { ...country, order: (a: string, b: string) => b.localeCompare(a) };
        const filter = filterValues(ordered, [row('Brazil', null, 9), row('India', null, 1)]);
        expect(filter.values.map((value) => value.value)).toEqual(['India', 'Brazil']);
    });
});

test('the unknown host group is a row of its own after the others, as values without a recorded value are', () => {
    const rows = [row('Brazil', null, 50), row('Brazil', 'Homo sapiens', 10), row('Brazil', 'Aedes aegypti', 2)];
    const table = crossTabOf({ rows, rowDimension: host, columnDimension: country, shownRows: 1 });
    expect(table.rows.map((entry) => entry.key)).toEqual(['human', OTHER, 'unknown']);
});
