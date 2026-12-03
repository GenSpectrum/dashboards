import {
    insertionLabel,
    mutationLabel,
    parseVariant,
    resolveVariant,
    TERM_SEPARATOR,
    type ReferenceSequences,
    type ResolvedTerm,
} from './variant.ts';

const JOIN = ` ${TERM_SEPARATOR} `;

/** The mutations of a query, each one a term. */
export function termsOf(query: string): string[] {
    return query
        .split(TERM_SEPARATOR)
        .map((term) => term.trim())
        .filter((term) => term !== '');
}

/**
 * Whether a term is one mutation, on a gene or segment of the reference genome and with symbols that it has, once the
 * reference sequences are known.
 */
export function isValidTerm(term: string, sequences?: ReferenceSequences): boolean {
    const parsed = term.includes(TERM_SEPARATOR) ? undefined : parseVariant(term);
    if (parsed?.ok !== true) {
        return false;
    }
    const resolved = sequences === undefined ? undefined : resolveVariant(parsed.terms, sequences);
    return resolved === undefined || resolved.ok;
}

/** Adds a term unless the query has the same mutation already, however it is written. */
export function withTerm(query: string, term: string, sequences?: ReferenceSequences): string {
    return includesMutation(query, term, sequences) ? query : [...termsOf(query), term].join(JOIN);
}

/** Whether a query has the mutation of a term already, however either is written. */
export function includesMutation(query: string, term: string, sequences?: ReferenceSequences): boolean {
    const mutation = mutationKeyOf(term, sequences);
    return termsOf(query).some((existing) => mutationKeyOf(existing, sequences) === mutation);
}

/** The mutation that a term stands for once the reference sequences are known, and otherwise the term as written. */
function mutationKeyOf(term: string, sequences: ReferenceSequences | undefined): string {
    const parsed = parseVariant(term);
    const resolved = parsed.ok && sequences !== undefined ? resolveVariant(parsed.terms, sequences) : undefined;
    return resolved?.ok === true ? JSON.stringify(resolved.terms) : term;
}

export function withoutTerm(query: string, index: number): string {
    return termsOf(query)
        .filter((_, position) => position !== index)
        .join(JOIN);
}

/**
 * A valid term as the mutation box writes it: the gene or segment as the reference genome names it, and the
 * symbols in capitals (`f:k68n` is `F:K68N`). Other terms are returned as they are.
 */
export function writtenTerm(term: string, sequences: ReferenceSequences): string {
    const parsed = parseVariant(term);
    const resolved = parsed.ok ? resolveVariant(parsed.terms, sequences) : undefined;
    if (!parsed.ok || resolved?.ok !== true || resolved.terms.length !== 1) {
        return term;
    }
    const [typed] = parsed.terms;
    const [written] = resolved.terms;
    return written.type === 'insertion'
        ? insertionLabel(written)
        : mutationLabel({ ...written, from: typed.type === 'mutation' ? typed.from : undefined });
}

/**
 * The terms of a query that the mutation box could have written: each term as the box writes it, joined as the box
 * joins them, and no mutation twice. Undefined for another query.
 */
export function parseQuery(query: string, sequences: ReferenceSequences): ResolvedTerm[] | undefined {
    const parsed = parseVariant(query);
    const resolved = parsed.ok ? resolveVariant(parsed.terms, sequences) : undefined;
    const terms = termsOf(query);
    if (
        resolved?.ok !== true ||
        terms.join(JOIN) !== query ||
        terms.some((term) => writtenTerm(term, sequences) !== term)
    ) {
        return undefined;
    }
    const mutations = resolved.terms.map((term) => JSON.stringify(term));
    return new Set(mutations).size === mutations.length ? resolved.terms : undefined;
}

/** Whether a draft term reads like a nucleotide mutation or position, so that nucleotide suggestions are worth asking for. */
export function looksNucleotide(text: string): boolean {
    const trimmed = text.trim();
    return trimmed !== '' && !trimmed.includes(':') && /^[ACGTUacgtu]?\d/.test(trimmed);
}
