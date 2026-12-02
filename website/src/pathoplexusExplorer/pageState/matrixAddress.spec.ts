import { describe, expect, test } from 'vitest';

import { addressOf, chosenAxes, isMatrixAddress, withChange, MATRIX_PATH, parseParams } from './matrixAddress.ts';
import { MEASURE, MAX_SHOWN, ROW_LABELS, SHOWN_COLUMNS, SHOWN_ROWS, TOTAL } from '../dataLayer/analyses/crossTab.ts';
import { dimensionsFor, NOTHING } from '../dataLayer/filters/dimensions.ts';
import { CATALOG } from '../domain/catalog.ts';

function roundTrip(search: string) {
    return addressOf(parseParams(new URLSearchParams(search)));
}

test('a matrix nobody has touched is the bare path', () => {
    expect(addressOf(parseParams(new URLSearchParams()))).toBe(MATRIX_PATH);
});

test('the selection, the period, the two dimensions and the cell are read back as they were written', () => {
    const search = 'sel=country%3DBrazil&when=2024-01-01%2F2024-12-31&rows=host&cols=year&cell=row';
    expect(roundTrip(search)).toBe(`${MATRIX_PATH}?${search}`);
});

test('what the page opens with is left out of its address', () => {
    expect(roundTrip('rows=country&cols=pathogen&cell=count')).toBe(MATRIX_PATH);
});

test('a date that is no date is dropped rather than queried', () => {
    expect(parseParams(new URLSearchParams('when=2024-02-29/..')).selection.period.from).toBe('2024-02-29');
});

test('a measure the page does not know is counted as sequences', () => {
    expect(parseParams(new URLSearchParams('cell=nonsense')).measure).toBe(MEASURE.count);
});

test('how many rows and columns the table shows is part of the address', () => {
    expect(roundTrip('maxRows=40&maxCols=25')).toBe(`${MATRIX_PATH}?maxRows=40&maxCols=25`);
    expect(roundTrip('')).toBe(MATRIX_PATH);
});

test('a limit the page cannot draw is brought within what it can', () => {
    const asked = parseParams(new URLSearchParams('maxRows=5000&maxCols=0'));
    expect(asked.shownRows).toBe(MAX_SHOWN);
    expect(asked.shownColumns).toBe(SHOWN_COLUMNS);
    const nonsense = parseParams(new URLSearchParams('maxRows=many&maxCols=12.7'));
    expect(nonsense.shownRows).toBe(SHOWN_ROWS);
    expect(nonsense.shownColumns).toBe(12);
});

test('the column that the rows are ordered by is part of the address', () => {
    expect(roundTrip('sort=-Brazil')).toBe(`${MATRIX_PATH}?sort=-Brazil`);
    expect(parseParams(new URLSearchParams('sort=-Brazil')).sort).toEqual({ column: 'Brazil', descending: true });
    expect(parseParams(new URLSearchParams('sort=Brazil')).sort).toEqual({ column: 'Brazil', descending: false });
    expect(parseParams(new URLSearchParams('sort=-%28total%29')).sort).toEqual({ column: TOTAL, descending: true });
    expect(roundTrip('sort=-%28total%29')).toBe(`${MATRIX_PATH}?sort=-%28total%29`);
    expect(parseParams(new URLSearchParams('sort=%28none%29')).sort).toEqual({ column: NOTHING, descending: false });
    expect(roundTrip('sort=-%28none%29')).toBe(`${MATRIX_PATH}?sort=-%28none%29`);
    expect(parseParams(new URLSearchParams('sort=%28names%29')).sort).toEqual({
        column: ROW_LABELS,
        descending: false,
    });
    expect(roundTrip('sort=%28names%29')).toBe(`${MATRIX_PATH}?sort=%28names%29`);
});

describe('what a change does to the ordering', () => {
    const sorted = parseParams(new URLSearchParams('sel=country%3DBrazil&rows=host&cols=year&sort=-2024'));

    test('what a cell shows, and the dimension of the columns, replace what was ordered by', () => {
        expect(withChange(sorted, { measure: MEASURE.row }).sort).toBeUndefined();
        expect(withChange(sorted, { columns: 'country' }).sort).toBeUndefined();
    });

    test('the dimension of the rows, a filter and the rest of the table keep it', () => {
        expect(withChange(sorted, { rows: 'country' }).sort).toEqual({ column: '2024', descending: true });
        expect(withChange(sorted, { selection: { dimensions: {}, period: {} } }).sort).toEqual({
            column: '2024',
            descending: true,
        });
        expect(withChange(sorted, { shownRows: 40 }).sort).toEqual({ column: '2024', descending: true });
    });

    test('ordering by another column is itself a change of the ordering', () => {
        expect(withChange(sorted, { sort: { column: '2023', descending: false } }).sort?.column).toBe('2023');
        expect(withChange(sorted, { sort: undefined }).sort).toBeUndefined();
    });
});

describe('an address that the matrix controls cannot produce does not exist', () => {
    const exists = (search: string) => isMatrixAddress(new URLSearchParams(search));

    test('the default and chosen layouts exist', () => {
        expect(exists('')).toBe(true);
        expect(exists('sel=pathogen=rsv_a&rows=level:lineage&cols=year&cell=row&maxRows=40&sort=-(total)')).toBe(true);
    });

    test('unknown values, axes and settings do not', () => {
        for (const search of [
            'sel=pathogen=nope',
            'sel=pathogenGroup=nope',
            'sel=host=nope',
            'sel=group=0001',
            'rows=bogus',
            'rows=country&cols=country',
            'sel=pathogen=rsv_a,rsv_b&rows=level:lineage',
            'when=2999-01-01/..',
            'when=../..',
            'when=/2024-01-01',
            'when=2024-01-01/',
            'cell=nope',
            'maxRows=0',
            'maxRows=9999',
            'sort=-',
        ]) {
            expect(exists(search), search).toBe(false);
        }
    });
});

describe('the dimensions on the rows and the columns', () => {
    const axes = dimensionsFor({ catalog: CATALOG, tables: ['mpox'] }).filter((dimension) => dimension.axis !== false);
    const ids = (chosen: ReturnType<typeof chosenAxes>) => [chosen.rowDimension.id, chosen.columnDimension.id];

    test('are those that the address names', () => {
        expect(ids(chosenAxes(axes, 'host', 'year'))).toEqual(['host', 'year']);
    });

    test('fall back to the default layout where the selection does not offer one', () => {
        expect(ids(chosenAxes(axes, 'level:serotype', 'level:serotype'))).toEqual(['country', 'pathogen']);
        expect(ids(chosenAxes(axes, 'host', 'level:serotype'))).toEqual(['host', 'pathogen']);
    });

    test('are two different dimensions', () => {
        expect(ids(chosenAxes(axes, 'pathogen', 'pathogen'))[1]).not.toBe('pathogen');
    });
});
