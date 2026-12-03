import { formatConstraints, parseConstraints, withoutStrandedChoices } from './matrixSelection.ts';
import {
    MEASURE,
    MEASURES,
    OTHER,
    ROW_LABELS,
    SHOWN_COLUMNS,
    SHOWN_ROWS,
    TOTAL,
    clampShown,
    type Measure,
    type Sort,
} from '../dataLayer/analyses/crossTab.ts';
import { dimensionById, NOTHING, type Dimension } from '../dataLayer/filters/dimensions.ts';
import { matrixScope, type Selection } from '../dataLayer/filters/selection.ts';
import { parsePeriodKey, periodKey } from '../domain/dates.ts';

export const MATRIX_PATH = '/pathoplexus-explorer/matrix';

export const MATRIX_LABEL = 'Matrix';

export const DEFAULT_ROWS = 'country';
export const DEFAULT_COLUMNS = 'pathogen';

export type MatrixParams = {
    selection: Selection;
    rows: string;
    columns: string;
    measure: Measure;
    shownRows: number;
    shownColumns: number;
    sort?: Sort;
};

/** Stable URL tokens for special sorting columns. */
const SORT_TOKENS: readonly { token: string; column: string }[] = [
    { token: '(total)', column: TOTAL },
    { token: '(other)', column: OTHER },
    { token: '(names)', column: ROW_LABELS },
    { token: '(none)', column: NOTHING },
];

function parseSort(value: string | null): Sort | undefined {
    if (value === null || value === '') {
        return undefined;
    }
    const descending = value.startsWith('-');
    const column = descending ? value.slice(1) : value;
    if (column === '') {
        return undefined;
    }
    const named = SORT_TOKENS.find((entry) => entry.token === column);
    return { column: named?.column ?? column, descending };
}

function formatSort(sort: Sort | undefined): string | undefined {
    if (sort === undefined) {
        return undefined;
    }
    const named = SORT_TOKENS.find((entry) => entry.column === sort.column);
    return `${sort.descending ? '-' : ''}${named?.token ?? sort.column}`;
}

function limitOf(params: URLSearchParams, name: string, fallback: number): number {
    const value = Number(params.get(name));
    return Number.isFinite(value) && value >= 1 ? clampShown(value) : fallback;
}

const PARAMETERS = ['sel', 'when', 'rows', 'cols', 'cell', 'maxRows', 'maxCols', 'sort'];

/**
 * Open only an address that the matrix's own controls can produce. Values that only the data can confirm, such as a
 * recorded country, are checked by the page once it has the recorded values.
 */
export function isMatrixAddress(params: URLSearchParams): boolean {
    const constraints = parseConstraints(params.get('sel'));
    if (
        PARAMETERS.some((name) => params.getAll(name).length > 1) ||
        parsePeriodKey(params.get('when')) === undefined ||
        constraints === undefined
    ) {
        return false;
    }
    const { dimensions } = matrixScope(constraints);
    const axes = dimensions.filter((dimension) => dimension.axis !== false).map((dimension) => dimension.id);
    const rows = params.get('rows') ?? DEFAULT_ROWS;
    const columns = params.get('cols') ?? DEFAULT_COLUMNS;
    const cell = params.get('cell');
    const sort = params.get('sort');
    return (
        withoutStrandedChoices(constraints, dimensions) === undefined &&
        axes.includes(rows) &&
        axes.includes(columns) &&
        rows !== columns &&
        (cell === null || MEASURES.some((entry) => entry.id === cell)) &&
        isShownCount(params.get('maxRows')) &&
        isShownCount(params.get('maxCols')) &&
        (sort === null || parseSort(sort) !== undefined)
    );
}

function isShownCount(value: string | null): boolean {
    return value === null || (/^[1-9]\d*$/.test(value) && clampShown(Number(value)) === Number(value));
}

export function parseParams(params: URLSearchParams): MatrixParams {
    const measure = params.get('cell');
    return {
        selection: {
            dimensions: parseConstraints(params.get('sel')) ?? {},
            period: parsePeriodKey(params.get('when')) ?? {},
        },
        rows: params.get('rows') ?? DEFAULT_ROWS,
        columns: params.get('cols') ?? DEFAULT_COLUMNS,
        measure: MEASURES.some((entry) => entry.id === measure) ? (measure as Measure) : MEASURE.count,
        shownRows: limitOf(params, 'maxRows', SHOWN_ROWS),
        shownColumns: limitOf(params, 'maxCols', SHOWN_COLUMNS),
        sort: parseSort(params.get('sort')),
    };
}

/** Omit defaults from the canonical Matrix URL. */
export function searchOf(params: MatrixParams): URLSearchParams {
    const search = new URLSearchParams();
    const set = (name: string, value: string | undefined) => {
        if (value !== undefined && value !== '') {
            search.set(name, value);
        }
    };
    set('sel', formatConstraints(params.selection.dimensions));
    set('when', periodKey(params.selection.period));
    set('rows', params.rows === DEFAULT_ROWS ? undefined : params.rows);
    set('cols', params.columns === DEFAULT_COLUMNS ? undefined : params.columns);
    set('cell', params.measure === MEASURE.count ? undefined : params.measure);
    set('maxRows', params.shownRows === SHOWN_ROWS ? undefined : String(params.shownRows));
    set('maxCols', params.shownColumns === SHOWN_COLUMNS ? undefined : String(params.shownColumns));
    set('sort', formatSort(params.sort));
    return search;
}

/** Clear sorting when the column dimension or cell measure changes. */
export function withChange(previous: MatrixParams, change: Partial<MatrixParams>): MatrixParams {
    const next = { ...previous, ...change };
    if ('sort' in change) {
        return next;
    }
    const replaced = next.measure !== previous.measure || next.columns !== previous.columns;
    return replaced ? { ...next, sort: undefined } : next;
}

export function addressOf(params: MatrixParams): string {
    const query = searchOf(params).toString();
    return query === '' ? MATRIX_PATH : `${MATRIX_PATH}?${query}`;
}

export function matrixPageTitle(): string {
    return `${MATRIX_LABEL} | GenSpectrum`;
}

/**
 * The dimensions on the rows and the columns: those that the address names where the selection offers them, and
 * otherwise the default layout, with two different dimensions.
 */
export function chosenAxes(
    axes: readonly Dimension[],
    rows: string,
    columns: string,
): { rowDimension: Dimension; columnDimension: Dimension } {
    const rowDimension = dimensionById(axes, rows) ?? dimensionById(axes, DEFAULT_ROWS) ?? axes[0];
    const chosenColumn = dimensionById(axes, columns) ?? dimensionById(axes, DEFAULT_COLUMNS);
    const columnDimension =
        chosenColumn !== undefined && chosenColumn !== rowDimension
            ? chosenColumn
            : (axes.find((dimension) => dimension !== rowDimension) ?? axes[0]);
    return { rowDimension, columnDimension };
}
