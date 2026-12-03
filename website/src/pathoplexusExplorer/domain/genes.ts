/** Locate reference proteins by exact matches in translations of the nucleotide reference. */

import { residueOf, reverseComplement, translate } from './codons.ts';
import { displayNameOf } from './reference.ts';
import { formatCount } from './statistics.ts';
import {
    MUTATION_KIND,
    type ReferenceSequences,
    type ResolvedInsertion,
    type ResolvedMutation,
    type ResolvedTerm,
} from './variant.ts';

export const STRAND = { forward: '+', reverse: '-' } as const;
export type Strand = (typeof STRAND)[keyof typeof STRAND];

export type GeneLocation = {
    /** The gene's name as the report writes it, which for a dengue gene leaves out its serotype. */
    gene: string;
    segment: string;
    strand: Strand;
    /** First base of the first codon, in 1-based forward-strand coordinates. */
    start: number;
    length: number;
};

export type Codon = {
    /** Codon positions in transcription order, in 1-based forward-strand coordinates. */
    positions: [number, number, number];
    /** Reference bases in transcription order, complemented on the reverse strand. */
    bases: string;
    residue: string;
};

/** Where each protein is written on the genome; a protein without exactly one match cannot be placed and is left out. */
export function locateGenes(options: {
    segments: ReadonlyMap<string, string>;
    proteins: ReadonlyMap<string, string>;
}): Map<string, GeneLocation> {
    const located = new Map<string, GeneLocation>();
    const frames = new Map<string, string>();
    const frameOf = (segment: string, sequence: string, strand: Strand, frame: number): string => {
        const key = `${segment}|${strand}|${frame}`;
        const found = frames.get(key);
        if (found !== undefined) {
            return found;
        }
        const translated = translate(strand === STRAND.forward ? sequence : reverseComplement(sequence), frame);
        frames.set(key, translated);
        return translated;
    };

    for (const [gene, protein] of options.proteins) {
        const wanted = protein.replace(/\*+$/, '');
        if (wanted.length < 3) {
            continue;
        }
        const places: GeneLocation[] = [];
        for (const [segment, sequence] of options.segments) {
            for (const strand of Object.values(STRAND)) {
                for (let frame = 0; frame < 3; frame++) {
                    const translated = frameOf(segment, sequence, strand, frame);
                    for (let at = translated.indexOf(wanted); at !== -1; at = translated.indexOf(wanted, at + 1)) {
                        const offset = frame + at * 3;
                        places.push({
                            gene,
                            segment,
                            strand,
                            start: strand === STRAND.forward ? offset + 1 : sequence.length - offset,
                            length: wanted.length,
                        });
                    }
                }
            }
        }
        // Repeated matches, including those in terminal inverted repeats, do not identify a unique location.
        if (places.length === 1) {
            located.set(gene, places[0]);
        }
    }
    return located;
}

export function codonOf(location: GeneLocation, residue: number, segment: string): Codon | undefined {
    if (residue < 1 || residue > location.length) {
        return undefined;
    }
    const step = location.strand === STRAND.forward ? 1 : -1;
    const first = location.start + (residue - 1) * 3 * step;
    const positions: [number, number, number] = [first, first + step, first + 2 * step];
    const bases = positions.map((position) => basesAt(segment, position, location.strand)).join('');
    return { positions, bases, residue: residueOf(bases) };
}

function basesAt(segment: string, position: number, strand: Strand): string {
    const base = segment[position - 1] ?? 'N';
    return strand === STRAND.forward ? base.toUpperCase() : reverseComplement(base) || 'N';
}

export type GenomeMap = { segments: { name: string; length: number; offset: number }[]; length: number };

export function genomeMapOf(segments: ReadonlyMap<string, string>): GenomeMap {
    let offset = 0;
    const laid = [...segments.entries()].map(([name, sequence]) => {
        const entry = { name, length: sequence.length, offset };
        offset += sequence.length;
        return entry;
    });
    return { segments: laid, length: offset };
}

/** The symbols of a reference genome: each segment's bases and each gene's residues, by name. */
export type ReferenceSymbols = {
    segments: ReadonlyMap<string, string>;
    proteins: ReadonlyMap<string, string>;
};

export type Genome = ReferenceSymbols & {
    genes: Map<string, GeneLocation>;
    map: GenomeMap;
};

/** The genome of a reference, from its sequences as recorded by their own names (see `ownReferenceName`). */
export function genomeOf(sequences: ReferenceSequences, recorded: ReadonlyMap<string, string>): Genome {
    const held = (wanted: readonly { name: string }[]) =>
        new Map(
            wanted.flatMap((sequence) => {
                const found = recorded.get(sequence.name);
                return found === undefined ? [] : [[sequence.name, found.toUpperCase()] as const];
            }),
        );
    const segments = held(sequences.nucleotide);
    const proteins = held(sequences.aminoAcid);
    const genes = locateGenes({ segments, proteins });
    const located = new Map(
        [...genes].map(([name, location]) => [name, { ...location, gene: displayNameOf(sequences, name) }]),
    );
    return { segments, proteins, genes: located, map: genomeMapOf(segments) };
}

/** The reference symbol at the position of a mutation, whatever symbol the query names as the reference. */
export function referenceSymbolOf(reference: ReferenceSymbols, mutation: ResolvedMutation): string | undefined {
    const source =
        mutation.kind === MUTATION_KIND.nucleotide
            ? reference.segments.get(mutation.sequence)
            : reference.proteins.get(mutation.sequence);
    return source?.[mutation.position - 1];
}

/**
 * Why a term of a query lies beyond its gene or segment, if one does. An insertion follows its position, so it may
 * also come before the first symbol.
 */
export function outsideGenome(
    subject: { mutations: readonly ResolvedMutation[]; insertions: readonly ResolvedInsertion[] },
    genome: ReferenceSymbols,
): string | undefined {
    const placed = [
        ...subject.mutations.map((mutation) => ({ ...mutation, first: 1 })),
        ...subject.insertions.map((insertion) => ({ ...insertion, first: 0 })),
    ];
    for (const mutation of placed) {
        const sequence =
            mutation.kind === MUTATION_KIND.nucleotide
                ? genome.segments.get(mutation.sequence)
                : genome.proteins.get(mutation.sequence);
        if (sequence === undefined || (mutation.position >= mutation.first && mutation.position <= sequence.length)) {
            continue;
        }
        const nucleotide = mutation.kind === MUTATION_KIND.nucleotide;
        const reference = mutation.display === '' ? 'the reference' : `the reference for ${mutation.display}`;
        return `There is no ${nucleotide ? 'base' : 'residue'} ${formatCount(mutation.position)}, ${reference} is ${formatCount(sequence.length)} ${nucleotide ? 'bases' : 'residues'} long.`;
    }
    return undefined;
}

/**
 * Where a mutation lies on the genome map, counted from 0 across the segments: the base of a nucleotide mutation, the
 * first base of the codon of an amino acid one. Undefined where the reference does not place it.
 */
export function genomeOffsetOf(genome: Genome, mutation: ResolvedTerm): number | undefined {
    if (mutation.kind === MUTATION_KIND.nucleotide) {
        const segment = genome.map.segments.find((entry) => entry.name === mutation.sequence);
        return segment === undefined ? undefined : segment.offset + mutation.position - 1;
    }
    const located = genome.genes.get(mutation.sequence);
    const sequence = located === undefined ? undefined : genome.segments.get(located.segment);
    if (located === undefined || sequence === undefined) {
        return undefined;
    }
    const codon = codonOf(located, mutation.position, sequence);
    const segment = genome.map.segments.find((entry) => entry.name === located.segment);
    return codon === undefined || segment === undefined ? undefined : segment.offset + Math.min(...codon.positions) - 1;
}
