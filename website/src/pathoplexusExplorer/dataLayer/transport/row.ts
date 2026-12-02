/**
 * Typed reading of the rows that an instance sent.
 *
 * NDJSON arrives untyped. A reader handed a value of the wrong type throws and
 * names the column.
 *
 * These readers say only what type came back. What a value *means* belongs to
 * the domain.
 */

export type RhydbValue = string | number | boolean | null;
export type RhydbRow = Record<string, RhydbValue | undefined>;

export class RhydbRowError extends Error {
    readonly column: string;

    constructor(column: string, message: string) {
        super(`Column ${JSON.stringify(column)}: ${message}`);
        this.name = 'RhydbRowError';
        this.column = column;
    }
}

/** Text, which must be present and not null. */
export function readText(row: RhydbRow, column: string): string {
    const value = row[column];
    if (typeof value === 'string') {
        return value;
    }
    throw new RhydbRowError(column, `expected text, got ${describe(value)}`);
}

/**
 * Text or null, where null is data.
 *
 * A column that is missing altogether throws.
 */
export function readOptionalText(row: RhydbRow, column: string): string | null {
    const value = row[column];
    if (value === null || typeof value === 'string') {
        return value;
    }
    if (typeof value === 'number') {
        // RhyDB sends integer columns, such as the submitting group's ID, as numbers.
        return String(value);
    }
    throw new RhydbRowError(column, `expected text or null, got ${describe(value)}`);
}

/** A number, which must be present and not null. */
export function readNumber(row: RhydbRow, column: string): number {
    const value = row[column];
    if (typeof value === 'number') {
        return value;
    }
    throw new RhydbRowError(column, `expected a number, got ${describe(value)}`);
}

/** A count, which the queries name `n` unless a row holds several. */
export function readCount(row: RhydbRow, column = 'n'): number {
    return readNumber(row, column);
}

/** The counts of grouped rows added up. */
export function sumCounts(rows: readonly RhydbRow[]): number {
    return rows.reduce((sum, row) => sum + readCount(row), 0);
}

function describe(value: RhydbValue | undefined): string {
    return value === undefined ? 'no such column' : `${typeof value} ${JSON.stringify(value)}`;
}
