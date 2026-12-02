import { combineQueryResults, type Loadable } from './queryResult.ts';
import { useLineageHierarchy, useResolvedScopes } from './resolvedScope.ts';
import { useRows } from './rhydbQuery.ts';
import { entryScopeOf } from '../../domain/entryScopes.ts';
import type { ReportRef } from '../../domain/reports.ts';
import { accessionListQuery, entryTermsOf, entryTermsQuery, type EntryTerms } from '../queries/accessionList.ts';
import type { Queryable } from '../transport/relation.ts';

export type ReportEntries = {
    terms: Loadable<EntryTerms>;
    list: Queryable | undefined;
};

/** Pass a report only once it is ready to count, so that nothing is listed for a report without an analysis. */
export function useReportEntries(reference: ReportRef | undefined): ReportEntries {
    const hierarchy = useLineageHierarchy();
    const scope =
        reference === undefined || hierarchy.data === undefined ? undefined : entryScopeOf(reference, hierarchy.data);
    const resolved = useResolvedScopes(scope === undefined ? [] : [scope]);
    const entry = resolved.data?.[0];
    const counts = useRows(entry === undefined ? undefined : entryTermsQuery(entry), 'Data use terms');
    return {
        terms: combineQueryResults(counts.data === undefined ? undefined : entryTermsOf(counts.data), [
            hierarchy,
            resolved,
            counts,
        ]),
        list: entry === undefined ? undefined : accessionListQuery(entry.tables, entry.filter),
    };
}
