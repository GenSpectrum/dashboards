/** Compile resolved mutation queries, and the lineages of a subject, into RhyQL predicates. */

import type { Hierarchy } from '../../domain/lineages.ts';
import { MUTATION_KIND, type ResolvedTerm } from '../../domain/variant.ts';
import { definitionRelationsOf } from '../queries/lineageDefinitions.ts';
import { and, field, str, type Expr } from '../transport/expression.ts';
import {
    aminoAcidEquals,
    aminoAcidInsertionContains,
    hasAAMutation,
    hasMutation,
    insertionContains,
    nucleotideEquals,
} from '../transport/functions.ts';

/** A sequence matches a mutation query when it has every one of its mutations. */
export function compileVariant(terms: readonly ResolvedTerm[]): Expr {
    const [first, ...rest] = terms.map(compileTerm);
    return and(first, ...rest);
}

function compileTerm(term: ResolvedTerm): Expr {
    if (term.type === 'insertion') {
        const escaped = term.kind === MUTATION_KIND.aminoAcid ? term.value.replaceAll('*', '\\*') : term.value;
        const insertion = {
            position: term.position,
            value: escaped.replaceAll('?', '.*'),
            sequenceName: term.sequence,
        };
        return term.kind === MUTATION_KIND.nucleotide
            ? insertionContains(insertion)
            : aminoAcidInsertionContains(insertion);
    }
    const nucleotide = term.kind === MUTATION_KIND.nucleotide;
    const at = { position: term.position, sequenceName: term.sequence };
    if (term.to === undefined) {
        return nucleotide ? hasMutation(at) : hasAAMutation(at);
    }
    const symbol = { ...at, symbol: term.to };
    return nucleotide ? nucleotideEquals(symbol) : aminoAcidEquals(symbol);
}

/** Use the RhyDB lineage hierarchy when one is available for the selected column. */
export function lineageFilter(options: { table: string; column: string; value: string; hierarchy: Hierarchy }): Expr {
    const { table, column, value, hierarchy } = options;
    const target = field(column);
    const tree = hierarchy(table, column);
    if (tree?.has(value) !== true) {
        return target.eq(str(value));
    }
    return target.lineageFromTables({
        value: str(value),
        ...definitionRelationsOf(table, column),
    });
}
