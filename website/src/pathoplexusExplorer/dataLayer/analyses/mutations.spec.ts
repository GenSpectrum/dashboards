import { describe, expect, test } from 'vitest';

import {
    baselineFloor,
    commonOf,
    definingMutations,
    lineageMutationsOf,
    positionsToCover,
    type Mutation,
} from './mutations.ts';
import { mutationLabel, type ReferenceSequences } from '../../domain/variant.ts';
import type { RhydbRow } from '../transport/row.ts';

const SEQUENCES: ReferenceSequences = {
    nucleotide: [{ name: 'main', display: '' }],
    aminoAcid: [
        { name: 'F', display: 'F' },
        { name: 'G', display: 'G' },
    ],
};

function row(
    sequenceName: string,
    position: number,
    from: string,
    to: string,
    count: number,
    coverage = 100,
): RhydbRow {
    return {
        sequenceName,
        position,
        mutationFrom: from,
        mutationTo: to,
        count,
        coverage,
        proportion: count / coverage,
    };
}

const labels = (mutations: readonly Mutation[]) => mutations.map(mutationLabel);

describe('the mutations that set a lineage apart from the rest of its parent', () => {
    const lineage = [row('F', 206, 'I', 'M', 98), row('F', 68, 'K', 'N', 30), row('G', 7, 'A', 'T', 90)];
    const symbol = (value: string | null, n: number) => ({ symbol: value, n });
    const comparison = (profile: RhydbRow[], covered: [string, number, RhydbRow[]][] = []) => ({
        profile,
        positions: covered.map(([sequenceName, position]) => ({ sequenceName, position })),
        symbols: covered.map(([, , symbols]) => symbols),
    });

    test('are in at least 80% of the lineage and in fewer than 20% of the parent', () => {
        const parent = comparison([row('F', 206, 'I', 'M', 10), row('G', 7, 'A', 'T', 40)]);
        expect(labels(definingMutations(lineage, parent, SEQUENCES))).toEqual(['F:I206M']);
    });

    test('count a mutation that the parent profile lacks as absent from the parent where its sequences cover the position', () => {
        const parent = comparison(
            [],
            [
                ['F', 206, [symbol('I', 50)]],
                ['G', 7, [symbol(null, 50)]],
            ],
        );
        expect(labels(definingMutations(lineage, parent, SEQUENCES))).toEqual(['F:I206M']);
    });

    test('leave out a mutation whose position no sequence of the parent covers with a called symbol', () => {
        const parent = comparison(
            [],
            [
                ['F', 206, [symbol(null, 40), symbol('X', 7)]],
                ['G', 7, []],
            ],
        );
        expect(definingMutations(lineage, parent, SEQUENCES)).toEqual([]);
        expect(definingMutations(lineage, comparison([]), SEQUENCES)).toEqual([]);
    });

    test('are ordered by how much more often the lineage has them, then by place on the genome', () => {
        const own = [row('G', 7, 'A', 'T', 90), row('F', 206, 'I', 'M', 98), row('F', 68, 'K', 'N', 90)];
        const parent = comparison(
            [],
            [
                ['G', 7, [symbol('A', 5)]],
                ['F', 206, [symbol('I', 5)]],
                ['F', 68, [symbol('K', 5)]],
            ],
        );
        expect(labels(definingMutations(own, parent, SEQUENCES))).toEqual(['F:I206M', 'F:K68N', 'G:A7T']);
    });

    test('need the coverage only of the positions where the parent profile lacks a mutation that defines the lineage', () => {
        const parent = [row('F', 206, 'I', 'M', 10)];
        expect(positionsToCover(lineage, parent, SEQUENCES)).toEqual([{ sequenceName: 'G', position: 7 }]);
        const twice = [row('G', 7, 'A', 'T', 85), row('G', 7, 'A', 'S', 90)];
        expect(positionsToCover(twice, [], SEQUENCES)).toEqual([{ sequenceName: 'G', position: 7 }]);
    });

    test('are none where the lineage is not compared with a parent', () => {
        const figures = lineageMutationsOf({
            own: lineage,
            nucleotides: [],
            parent: undefined,
            wider: undefined,
            total: 100,
            sequences: SEQUENCES,
        });
        expect(figures.comparison).toBeUndefined();
        expect(figures.totals).toEqual({ nucleotide: 0, aminoAcid: 2 });
        expect(figures.common.every((mutation) => mutation.jaccard === undefined)).toBe(true);
    });
});

function profileRow(count: number, coverage: number): RhydbRow {
    return row('F', 10, 'A', 'T', count, coverage);
}

describe('the floor that the pathogen-wide mutation query asks from', () => {
    test("is the rarest of the lineage's own changes, over every sequence that the pathogen has", () => {
        const rows = [profileRow(900, 1000), profileRow(67, 100), profileRow(400, 500)];
        expect(baselineFloor(rows, 15580)).toBeCloseTo((67 / 15580) * 0.99, 10);
    });

    test("ignores the changes that are not the lineage's own", () => {
        const rows = [profileRow(900, 1000), profileRow(5, 100)];
        expect(baselineFloor(rows, 10000)).toBeCloseTo((900 / 10000) * 0.99, 10);
    });

    test('asks only for what every sequence carries where the lineage has no change of its own', () => {
        expect(baselineFloor([profileRow(10, 100)], 10000)).toBe(1);
    });

    test('waits for what it is counted against', () => {
        expect(baselineFloor(undefined, 10000)).toBeUndefined();
        expect(baselineFloor([profileRow(900, 1000)], undefined)).toBeUndefined();
    });

    test('is never above every sequence', () => {
        expect(baselineFloor([profileRow(900, 1000)], 100)).toBe(1);
    });
});

describe('the common mutations of a lineage', () => {
    const key = 'F:10T';

    test('have a Jaccard index over the lineage and the wider scope', () => {
        const [common] = commonOf([profileRow(90, 100)], SEQUENCES, new Map([[key, 120]]), 100);
        expect(common.jaccard).toBeCloseTo(90 / (100 + 120 - 90), 10);
    });

    test('have no Jaccard index without a wider scope', () => {
        const [common] = commonOf([profileRow(90, 100)], SEQUENCES, new Map(), 100);
        expect(common.jaccard).toBeUndefined();
    });

    test('are those in more than half of the lineage', () => {
        expect(commonOf([profileRow(50, 100)], SEQUENCES, new Map(), 100)).toEqual([]);
    });
});
