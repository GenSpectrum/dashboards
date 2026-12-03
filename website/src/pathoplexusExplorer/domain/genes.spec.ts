import { describe, expect, test } from 'vitest';

import { reverseComplement } from './codons.ts';
import {
    codonOf,
    genomeOf,
    genomeOffsetOf,
    locateGenes,
    outsideGenome,
    referenceSymbolOf,
    type GeneLocation,
} from './genes.ts';
import { MUTATION_KIND, type MutationKind } from './variant.ts';
import { defined } from '../test/defined.fixture.ts';

const protein = 'MSNK';
const codons = 'ATGAGCAACAAA';
const forward = `TTTTTT${codons}GGGGGG${reverseComplement('ATGTGGCCC')}AA`;

const genome = locateGenes({
    segments: new Map([['main', forward]]),
    proteins: new Map([
        ['F', `${protein}*`],
        ['R', 'MWP'],
    ]),
});

const geneOf = (name: string): GeneLocation => defined(genome.get(name), `the gene ${name}`);

test('a gene is found by translating the genome in every reading frame', () => {
    const f = geneOf('F');
    expect(f.segment).toBe('main');
    expect(f.strand).toBe('+');
    expect(f.start).toBe(7);
    expect(f.length).toBe(4);
});

test('a gene on the reverse strand is found there, and counted back along it', () => {
    const r = geneOf('R');
    expect(r.strand).toBe('-');
    const codon = defined(codonOf(r, 1, forward), 'the first codon of R');
    expect(codon.bases).toBe('ATG');
    expect(codon.residue).toBe('M');
    expect(codon.positions[0]).toBeGreaterThan(codon.positions[2]);
});

test('a protein no reading frame holds is reported as not located rather than placed by guesswork', () => {
    const edited = locateGenes({
        segments: new Map([['main', forward]]),
        proteins: new Map([['V', 'WWWWWW']]),
    });
    expect(edited.has('V')).toBe(false);
});

test('a residue names the three bases that write it', () => {
    const second = defined(codonOf(geneOf('F'), 2, forward), 'the second codon of F');
    expect(second.positions).toEqual([10, 11, 12]);
    expect(second.bases).toBe('AGC');
    expect(second.residue).toBe('S');
});

test('a protein that the genome writes twice is not placed at either copy', () => {
    // The same protein occurs at both ends of the test genome.
    const repeat = 'ATGAGCAACAAA';
    const both = `${repeat}TTTTTTTTT${reverseComplement(repeat)}`;
    const located = locateGenes({
        segments: new Map([['main', both]]),
        proteins: new Map([['OPG001', 'MSNK']]),
    });
    expect(located.has('OPG001')).toBe(false);
});

describe('a reference genome', () => {
    const sequences = {
        nucleotide: [{ name: 'main', display: '' }],
        aminoAcid: [{ name: 'F', display: 'F' }],
    };
    const genome = genomeOf(
        sequences,
        new Map([
            ['main', 'atgaaa'],
            ['F', 'MK'],
            ['other', 'CCC'],
        ]),
    );
    const mutation = (kind: MutationKind, sequence: string, position: number) => ({
        type: 'mutation' as const,
        kind,
        sequence,
        display: sequence === 'main' ? '' : sequence,
        position,
    });

    test('holds the symbols of the sequences that it names, in capitals', () => {
        expect([...genome.segments]).toEqual([['main', 'ATGAAA']]);
        expect([...genome.proteins]).toEqual([['F', 'MK']]);
    });

    test('gives the reference symbol at the position of a mutation', () => {
        expect(referenceSymbolOf(genome, mutation(MUTATION_KIND.nucleotide, 'main', 4))).toBe('A');
        expect(referenceSymbolOf(genome, mutation(MUTATION_KIND.aminoAcid, 'F', 2))).toBe('K');
        expect(referenceSymbolOf(genome, mutation(MUTATION_KIND.aminoAcid, 'F', 3))).toBeUndefined();
    });

    test('says which term lies beyond its sequence, an insertion being allowed before the first symbol', () => {
        const insertion = (position: number) => ({
            type: 'insertion' as const,
            kind: MUTATION_KIND.nucleotide,
            sequence: 'main',
            display: '',
            position,
            value: 'A',
        });
        expect(outsideGenome({ mutations: [], insertions: [insertion(0)] }, genome)).toBeUndefined();
        expect(
            outsideGenome({ mutations: [mutation(MUTATION_KIND.nucleotide, 'main', 6)], insertions: [] }, genome),
        ).toBeUndefined();
        expect(
            outsideGenome({ mutations: [mutation(MUTATION_KIND.nucleotide, 'main', 7)], insertions: [] }, genome),
        ).toBe('There is no base 7, the reference is 6 bases long.');
        expect(outsideGenome({ mutations: [mutation(MUTATION_KIND.aminoAcid, 'F', 3)], insertions: [] }, genome)).toBe(
            'There is no residue 3, the reference for F is 2 residues long.',
        );
    });

    test('places a nucleotide mutation at its base and an amino acid one at the first base of its codon', () => {
        const located = genomeOf(
            sequences,
            new Map([
                ['main', forward],
                ['F', protein],
            ]),
        );
        expect(genomeOffsetOf(located, mutation(MUTATION_KIND.nucleotide, 'main', 4))).toBe(3);
        expect(genomeOffsetOf(located, mutation(MUTATION_KIND.aminoAcid, 'F', 2))).toBe(9);
        expect(genomeOffsetOf(located, mutation(MUTATION_KIND.aminoAcid, 'G', 1))).toBeUndefined();
    });
});
