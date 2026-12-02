/**
 * The mutation query of the mutation report, as in CoV-Spectrum's basic search: one or more mutations joined by `&`,
 * all of which a sequence must have. A mutation is a substitution or deletion (`C466T`, `F:K68N`, `L:C1234T`,
 * `466-`), any change at a position (`466`, `F:68`), or an insertion (`ins_1234:ACG`, `ins_F:214:E?PE`). The symbols
 * are the ones LAPIS accepts.
 */

export const MUTATION_KIND = {
    nucleotide: 'nucleotide',
    aminoAcid: 'aminoAcid',
} as const;
export type MutationKind = (typeof MUTATION_KIND)[keyof typeof MUTATION_KIND];

export type MutationTerm = { type: 'mutation'; prefix?: string; from?: string; position: number; to?: string };

export type InsertionTerm = { type: 'insertion'; prefix?: string; position: number; value: string };

export type Term = MutationTerm | InsertionTerm;

export type ParseResult = { ok: true; terms: Term[] } | { ok: false };

export const TERM_SEPARATOR = '&';

const AMINO_ACIDS = 'ARNDCEQGHILKMFPSTWYV*';

/** The symbols before and after a position, and in an insertion, where `?` stands for any symbols. */
const SYMBOLS = {
    nucleotide: { from: 'ACGT', to: 'ACGTMRWSYKVHDBN-.', inserted: 'ACGTMRWSYKVHDBN?' },
    aminoAcid: { from: AMINO_ACIDS, to: `${AMINO_ACIDS}X-.`, inserted: `${AMINO_ACIDS}X?` },
} as const;

/** Symbols that some kind accepts, for a prefixed term whose kind is known only once the prefix is resolved. */
const ANY_KIND = {
    from: SYMBOLS.aminoAcid.from + SYMBOLS.nucleotide.from,
    to: SYMBOLS.aminoAcid.to + SYMBOLS.nucleotide.to,
    inserted: SYMBOLS.aminoAcid.inserted + SYMBOLS.nucleotide.inserted,
};

const MUTATION = /^([A-Z*]?)(\d+)([A-Z*.-]?)$/;

export function parseVariant(text: string): ParseResult {
    const words = text.split(TERM_SEPARATOR).map((word) => word.trim());
    const terms = words.map(termOf);
    return terms.every((term) => term !== undefined) ? { ok: true, terms } : { ok: false };
}

function termOf(word: string): Term | undefined {
    if (/^ins_/i.test(word)) {
        const parts = word
            .slice(4)
            .split(':')
            .map((part) => part.trim());
        if (parts.length < 2 || parts.length > 3) {
            return undefined;
        }
        const prefix = parts.length === 3 ? parts[0] : undefined;
        const [position, value] = parts.slice(-2);
        const inserted = value.toUpperCase();
        const symbols = prefix === undefined ? SYMBOLS.nucleotide : ANY_KIND;
        if (
            prefix === '' ||
            !/^\d+$/.test(position) ||
            !Number.isSafeInteger(Number(position)) ||
            inserted === '' ||
            !consistsOf(inserted, symbols.inserted)
        ) {
            return undefined;
        }
        return { type: 'insertion', prefix, position: Number(position), value: inserted };
    }
    const colon = word.indexOf(':');
    const prefix = colon < 0 ? undefined : word.slice(0, colon).trim();
    const match = MUTATION.exec((colon < 0 ? word : word.slice(colon + 1).trim()).toUpperCase());
    const symbols = prefix === undefined ? SYMBOLS.nucleotide : ANY_KIND;
    if (prefix === '' || match === null || Number(match[2]) < 1 || !Number.isSafeInteger(Number(match[2]))) {
        return undefined;
    }
    const [, from, position, to] = match;
    if (!consistsOf(from, symbols.from) || !consistsOf(to, symbols.to)) {
        return undefined;
    }
    return {
        type: 'mutation',
        prefix,
        from: from === '' ? undefined : from,
        position: Number(position),
        to: to === '' ? undefined : to,
    };
}

function consistsOf(text: string, symbols: string): boolean {
    for (const symbol of text) {
        if (!symbols.includes(symbol)) {
            return false;
        }
    }
    return true;
}

export type ReferenceSequence = { name: string; display: string };

export type ReferenceSequences = {
    nucleotide: readonly ReferenceSequence[];
    aminoAcid: readonly ReferenceSequence[];
};

/** A mutation on one sequence of the reference genome. Its reference symbol comes from the genome (`referenceSymbolOf`). */
export type ResolvedMutation = {
    type: 'mutation';
    kind: MutationKind;
    sequence: string;
    display: string;
    position: number;
    to?: string;
};

export type ResolvedInsertion = {
    type: 'insertion';
    kind: MutationKind;
    sequence: string;
    display: string;
    position: number;
    value: string;
};

export type ResolvedTerm = ResolvedMutation | ResolvedInsertion;

/**
 * A query that names a gene or segment that the reference genome lacks, or a symbol that its gene or segment does not
 * have, does not resolve.
 */
export type ResolveResult = { ok: true; terms: ResolvedTerm[] } | { ok: false };

class Unresolvable extends Error {}

export function resolveVariant(terms: readonly Term[], sequences: ReferenceSequences): ResolveResult {
    try {
        return { ok: true, terms: terms.map((term) => resolveTerm(term, sequences)) };
    } catch (error) {
        if (error instanceof Unresolvable) {
            return { ok: false };
        }
        throw error;
    }
}

function resolveTerm(term: Term, sequences: ReferenceSequences): ResolvedTerm {
    const sequence = findSequence(term.prefix, sequences);
    const symbols = SYMBOLS[sequence.kind];
    if (term.type === 'insertion') {
        if (!consistsOf(term.value, symbols.inserted)) {
            throw new Unresolvable();
        }
        return { type: 'insertion', ...sequence, position: term.position, value: term.value };
    }
    if (!consistsOf(term.from ?? '', symbols.from) || !consistsOf(term.to ?? '', symbols.to)) {
        throw new Unresolvable();
    }
    return { type: 'mutation', ...sequence, position: term.position, to: term.to };
}

function findSequence(
    prefix: string | undefined,
    sequences: ReferenceSequences,
): { kind: MutationKind; sequence: string; display: string } {
    const { nucleotide, aminoAcid } = sequences;
    if (prefix === undefined) {
        if (nucleotide.length === 1) {
            return { kind: MUTATION_KIND.nucleotide, sequence: nucleotide[0].name, display: nucleotide[0].display };
        }
        throw new Unresolvable();
    }
    const lower = prefix.toLowerCase();
    const gene = aminoAcid.find((sequence) => sequence.display.toLowerCase() === lower);
    if (gene !== undefined) {
        return { kind: MUTATION_KIND.aminoAcid, sequence: gene.name, display: gene.display };
    }
    const segment = nucleotide.find((sequence) => sequence.display !== '' && sequence.display.toLowerCase() === lower);
    if (segment !== undefined) {
        return { kind: MUTATION_KIND.nucleotide, sequence: segment.name, display: segment.display };
    }
    throw new Unresolvable();
}

export function mutationLabel(mutation: { display: string; from?: string; position: number; to?: string }): string {
    return `${mutation.display === '' ? '' : `${mutation.display}:`}${mutation.from ?? ''}${mutation.position}${mutation.to ?? ''}`;
}

export function insertionLabel(insertion: ResolvedInsertion): string {
    return `ins_${insertion.display === '' ? '' : `${insertion.display}:`}${insertion.position}:${insertion.value}`;
}

/** Returns a single mutation only when it is the entire query. */
export function singleMutationOf(terms: readonly ResolvedTerm[]): ResolvedMutation | undefined {
    return terms.length === 1 && terms[0].type === 'mutation' ? terms[0] : undefined;
}

export function insertionsOf(terms: readonly ResolvedTerm[]): ResolvedInsertion[] {
    return terms.filter((term) => term.type === 'insertion');
}

export function mutationsOf(terms: readonly ResolvedTerm[]): ResolvedMutation[] {
    return terms.filter((term) => term.type === 'mutation');
}
