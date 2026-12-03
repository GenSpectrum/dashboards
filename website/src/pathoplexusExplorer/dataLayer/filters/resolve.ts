import { lookupsNeeded, scopeFilter, type ScopeLookups } from './scope.ts';
import type { Hierarchy } from '../../domain/lineages.ts';
import { referenceOf, referenceSequencesOf, type ReferenceRow } from '../../domain/reference.ts';
import type { Scope } from '../../domain/scope.ts';
import { isPathogenNode, pathogensOf, type Catalog, type Subject } from '../../domain/subject.ts';
import type { ReferenceSequences } from '../../domain/variant.ts';
import type { TableFilter } from '../queries/builders.ts';
import { admin1ValuesQuery, valuesOf } from '../queries/columnValues.ts';
import { COLUMNS } from '../queries/columns.ts';
import { referenceGenomesQuery, referenceRowsOf } from '../queries/referenceGenomes.ts';
import type { Relation } from '../transport/relation.ts';
import type { RhydbRow } from '../transport/row.ts';

export type ResolvedScope = {
    scope: Scope;
    tables: string[];
    filter: TableFilter;
};

/** Register each distinct lookup once and retain its result position with the scope that needs it. */
export function scopePlan(scopes: readonly Scope[], catalog: Catalog) {
    const queries: Relation[] = [];
    const indices = new Map<string, number>();
    function register(query: Relation) {
        const key = query.render();
        const index = indices.get(key);
        if (index !== undefined) {
            return index;
        }
        const position = queries.push(query) - 1;
        indices.set(key, position);
        return position;
    }

    const pending = scopes.map((scope) => {
        const tables = pathogensOf(scope.what, catalog).map((pathogen) => pathogen.table);
        const needs = lookupsNeeded(scope);
        const divisions =
            needs.admin1Country === undefined ? undefined : register(admin1ValuesQuery(tables, needs.admin1Country));
        const references = needs.references ? register(referenceGenomesQuery()) : undefined;
        return { scope, tables, divisions, references };
    });
    function resolve(rows: readonly (readonly RhydbRow[])[], hierarchy: Hierarchy): ResolvedScope[] {
        return pending.map(({ scope, tables, divisions, references }) => {
            const lookups: ScopeLookups = {
                hierarchy,
                admin1Names: divisions === undefined ? undefined : valuesOf(rows[divisions], COLUMNS.admin1),
                references:
                    references === undefined
                        ? undefined
                        : referenceSequencesFor(scope.what, referenceRowsOf(rows[references])),
            };
            return { scope, tables, filter: scopeFilter(scope, lookups) };
        });
    }
    return { queries, resolve };
}

export function referenceSequencesFor(what: Subject, rows: readonly ReferenceRow[]): ReferenceSequences | undefined {
    if (!isPathogenNode(what)) {
        return undefined;
    }
    const reference = referenceOf(what.pathogen, what);
    return reference.status === 'needed' ? undefined : referenceSequencesOf(what.pathogen, reference, rows);
}
