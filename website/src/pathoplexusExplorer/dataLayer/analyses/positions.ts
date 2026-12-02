/**
 * How many sequences of a selection have a mutation, computed from the symbol counts at its position
 * (`symbolCountsQuery`). As in LAPIS, `count` is the number of sequences with the mutation and `coverage` the number
 * with a called symbol at the position; missing symbols count toward neither. Ambiguous symbols count toward neither
 * either, except for a bare position, where a nucleotide code that excludes the reference base counts as a change, as
 * RhyDB's and LAPIS's own counts do.
 */

import { displayNameOf } from '../../domain/reference.ts';
import {
    MUTATION_KIND,
    type MutationKind,
    type ReferenceSequences,
    type ResolvedMutation,
} from '../../domain/variant.ts';
import { AMBIGUOUS_AMINO_ACIDS, NUCLEOTIDE_CODES } from '../../mappingData/ambiguousSymbols.ts';
import type { ProportionRows } from '../queries/counts.ts';
import { readCount, readOptionalText, type RhydbRow } from '../transport/row.ts';

/** In a mutation query, a dot matches the reference symbol. */
const REFERENCE_SYMBOL = '.';

export type MutationCounts = {
    mutation: ResolvedMutation;
    /** The gene or segment name as reports show it, without the serotype suffix of the reference. */
    display: string;
    /** Sequences with a called symbol at the position. */
    coverage: number;
    /** Sequences with the mutation. */
    count: number;
    /** Sequences with an ambiguous symbol at the position that counts toward neither. */
    ambiguous: number;
    /** Sequences without a symbol at the position. */
    missing: number;
    /** The reference symbol at the position, if known. */
    reference: string | undefined;
};

type GroupCounts = {
    /** The values of the grouping columns. */
    values: (string | null)[];
    coverage: number;
    count: number;
};

const AMBIGUOUS_AMINO_ACID = new Set(AMBIGUOUS_AMINO_ACIDS);

/**
 * The counts of a mutation over the whole selection.
 *
 * `reference` is the reference symbol at the position, or undefined when the reference genome does not cover it.
 * Without it, a bare position such as `F:68` has a count of zero.
 */
export function mutationCountsOf(
    mutation: ResolvedMutation,
    sequences: ReferenceSequences,
    rows: readonly RhydbRow[],
    reference: string | undefined,
): MutationCounts {
    const whole = countsPerGroup(rows, mutation, [], reference).reduce(
        (sum, group) => ({ coverage: sum.coverage + group.coverage, count: sum.count + group.count }),
        { coverage: 0, count: 0 },
    );
    const sumWhere = (keep: (symbol: string | null) => boolean) =>
        rows.reduce((sum, row) => (keep(readOptionalText(row, 'symbol')) ? sum + readCount(row) : sum), 0);
    return {
        mutation,
        display: displayNameOf(sequences, mutation.sequence),
        coverage: whole.coverage,
        count: whole.count,
        ambiguous: sumWhere((symbol) => symbol !== null && !isCalled(symbol, mutation, reference)),
        missing: sumWhere((symbol) => symbol === null),
        reference,
    };
}

/** The counts of a mutation per combination of the `by` columns, in the order in which the rows first name them. */
function countsPerGroup(
    rows: readonly RhydbRow[],
    mutation: ResolvedMutation,
    by: readonly string[],
    reference: string | undefined,
): GroupCounts[] {
    const groups = new Map<string, GroupCounts>();
    for (const row of rows) {
        const values = by.map((column) => readOptionalText(row, column));
        const key = JSON.stringify(values);
        const group = groups.get(key) ?? { values, coverage: 0, count: 0 };
        const symbol = readOptionalText(row, 'symbol');
        const n = readCount(row);
        if (symbol !== null && isCalled(symbol, mutation, reference)) {
            group.coverage += n;
            if (carries(symbol, mutation, reference)) {
                group.count += n;
            }
        }
        groups.set(key, group);
    }
    return [...groups.values()];
}

/**
 * The count and coverage of a mutation per combination of the `by` columns, as the rows of a proportion: `own` holds
 * the counts and `all` the coverage, each row with its grouping columns.
 */
export function coverageRowsOf(
    rows: readonly RhydbRow[],
    mutation: ResolvedMutation,
    by: readonly string[],
    reference: string | undefined,
): ProportionRows {
    const own: RhydbRow[] = [];
    const all: RhydbRow[] = [];
    for (const group of countsPerGroup(rows, mutation, by, reference)) {
        const columns = Object.fromEntries(by.map((column, index) => [column, group.values[index]]));
        own.push({ ...columns, n: group.count });
        all.push({ ...columns, n: group.coverage });
    }
    return { own, all };
}

/**
 * Whether a symbol counts toward the coverage of a mutation: any unambiguous symbol, the symbol that the mutation
 * names even where it is an ambiguity code, as RhyDB counts it so, and for a bare position also a nucleotide code that
 * excludes the reference base, since every base that it stands for is a change.
 */
function isCalled(symbol: string, mutation: ResolvedMutation, reference: string | undefined): boolean {
    const upper = symbol.toUpperCase();
    if (!isAmbiguous(upper, mutation.kind) || upper === mutation.to?.toUpperCase()) {
        return true;
    }
    const bases = NUCLEOTIDE_CODES[upper] as string | undefined;
    return (
        mutation.kind === MUTATION_KIND.nucleotide &&
        mutation.to === undefined &&
        reference !== undefined &&
        bases !== undefined &&
        !bases.includes(reference.toUpperCase())
    );
}

/** The sequences with a called symbol, from rows grouped by the symbol at one position: neither missing nor ambiguous. */
export function calledCount(rows: readonly RhydbRow[], kind: MutationKind): number {
    return rows.reduce((sum, row) => {
        const symbol = readOptionalText(row, 'symbol');
        return symbol === null || isAmbiguous(symbol.toUpperCase(), kind) ? sum : sum + readCount(row);
    }, 0);
}

function isAmbiguous(upper: string, kind: MutationKind): boolean {
    return kind === MUTATION_KIND.nucleotide ? upper in NUCLEOTIDE_CODES : AMBIGUOUS_AMINO_ACID.has(upper);
}

/** A bare position is carried by any symbol other than the reference, `.` by the reference itself. */
function carries(symbol: string, mutation: ResolvedMutation, reference: string | undefined): boolean {
    const upper = symbol.toUpperCase();
    if (mutation.to === undefined) {
        return reference !== undefined && upper !== reference.toUpperCase();
    }
    if (mutation.to === REFERENCE_SYMBOL) {
        return upper === reference?.toUpperCase();
    }
    return upper === mutation.to.toUpperCase();
}
