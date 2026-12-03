import { describe, expect, test } from 'vitest';

import { coverageRowsOf, mutationCountsOf } from './positions.ts';
import { MUTATION_KIND, type ResolvedMutation } from '../../domain/variant.ts';
import type { RhydbRow } from '../transport/row.ts';

/* eslint-disable @typescript-eslint/naming-convention -- the keys are symbols */

const SEQUENCES = {
    nucleotide: [{ name: 'main', display: '' }],
    aminoAcid: [{ name: 'E-DENV-2', display: 'E' }],
};

function nucleotide(to: string | undefined): ResolvedMutation {
    return { type: 'mutation', kind: MUTATION_KIND.nucleotide, sequence: 'main', display: '', position: 466, to };
}

const symbols = (counts: Readonly<Record<string, number>>, missing = 0): RhydbRow[] => [
    ...Object.entries(counts).map(([symbol, n]) => ({ symbol, n })),
    ...(missing > 0 ? [{ symbol: null, n: missing }] : []),
];

describe('the counts of a mutation', () => {
    const rows = symbols({ T: 30, C: 50, N: 5, Y: 3, t: 2 }, 10);

    test('counts the sequences with a called symbol, and apart from them the ambiguous and the missing', () => {
        const counts = mutationCountsOf(nucleotide('T'), SEQUENCES, rows, 'C');
        expect(counts).toMatchObject({ coverage: 82, count: 32, ambiguous: 8, missing: 10, reference: 'C' });
    });

    test('counts a bare position as carried by every called symbol other than the reference', () => {
        expect(mutationCountsOf(nucleotide(undefined), SEQUENCES, rows, 'C').count).toBe(32);
        expect(mutationCountsOf(nucleotide(undefined), SEQUENCES, rows, undefined).count).toBe(0);
    });

    test('counts a code that excludes the reference base as a change at a bare position, and only there', () => {
        const coded = symbols({ T: 30, C: 50, W: 4, R: 2, Y: 3, N: 5 });
        expect(mutationCountsOf(nucleotide(undefined), SEQUENCES, coded, 'C')).toMatchObject({
            coverage: 86,
            count: 36,
            ambiguous: 8,
        });
        expect(mutationCountsOf(nucleotide('T'), SEQUENCES, coded, 'C')).toMatchObject({
            coverage: 80,
            count: 30,
            ambiguous: 14,
        });
    });

    test('counts the ambiguity code that the mutation names as its symbol, as RhyDB does', () => {
        expect(mutationCountsOf(nucleotide('N'), SEQUENCES, rows, 'C')).toMatchObject({
            coverage: 87,
            count: 5,
            ambiguous: 3,
        });
    });

    test('counts a dot as carried by the reference symbol', () => {
        expect(mutationCountsOf(nucleotide('.'), SEQUENCES, rows, 'C').count).toBe(50);
    });

    test('counts a deletion like any other symbol', () => {
        expect(mutationCountsOf(nucleotide('-'), SEQUENCES, symbols({ '-': 4, 'C': 6 }), 'C')).toMatchObject({
            coverage: 10,
            count: 4,
        });
    });

    test('is all zeros where the selection holds no sequence', () => {
        expect(mutationCountsOf(nucleotide('T'), SEQUENCES, [], 'C')).toMatchObject({
            coverage: 0,
            count: 0,
            ambiguous: 0,
            missing: 0,
        });
    });

    test('takes only X as ambiguous for an amino acid, since the nucleotide codes are residues', () => {
        const residue: ResolvedMutation = { ...nucleotide('N'), kind: MUTATION_KIND.aminoAcid, sequence: 'E-DENV-2' };
        const counts = mutationCountsOf(residue, SEQUENCES, symbols({ N: 7, X: 2, K: 1 }), 'K');
        expect(counts).toMatchObject({ display: 'E', coverage: 8, count: 7, ambiguous: 2 });
    });
});

test('a mutation is counted per group, each group on its own', () => {
    const rows = [
        { country: 'Uganda', symbol: 'T', n: 3 },
        { country: 'Kenya', symbol: 'C', n: 4 },
        { country: 'Uganda', symbol: 'C', n: 1 },
        { country: null, symbol: 'T', n: 2 },
    ];
    expect(coverageRowsOf(rows, nucleotide('T'), ['country'], 'C')).toEqual({
        own: [
            { country: 'Uganda', n: 3 },
            { country: 'Kenya', n: 0 },
            { country: null, n: 2 },
        ],
        all: [
            { country: 'Uganda', n: 4 },
            { country: 'Kenya', n: 4 },
            { country: null, n: 2 },
        ],
    });
});
