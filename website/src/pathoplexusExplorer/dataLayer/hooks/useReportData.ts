import { useMemo } from 'react';

import { combineQueryResults, type Loadable } from './queryResult.ts';
import {
    useBreakdown,
    useBreakdownSpec,
    useMapCounts,
    useOverTimeRows,
    useQueryOn,
    useResolvedScope,
} from './resolvedScope.ts';
import type { Scope } from '../../domain/scope.ts';
import { summaryOf } from '../analyses/summary.ts';
import type { ResolvedScope } from '../filters/resolve.ts';
import { COLUMNS } from '../queries/columns.ts';
import { hostCountsQuery, submittingGroupCountsQuery } from '../queries/counts.ts';
import { metadataAvailabilityQuery } from '../queries/metadataAvailability.ts';
import { rankedValuesOf, rankedValuesQuery, valueTotalsQuery, type RankedValues } from '../queries/rankedValues.ts';
import type { RhydbRow } from '../transport/row.ts';

function useMetadataAvailability(resolved: Loadable<ResolvedScope>): Loadable<RhydbRow[]> {
    return useQueryOn(resolved, metadataAvailabilityQuery, 'Metadata availability');
}

export const CREDITS_SHOWN = 5;

/** Fetch the ranked rows and totals separately to calculate the Other row without fetching every value. */
function useRankedValues(resolved: Loadable<ResolvedScope>, column: string, label: string): Loadable<RankedValues> {
    const top = useQueryOn(resolved, (scope) => rankedValuesQuery(scope, column, CREDITS_SHOWN), label);
    const totals = useQueryOn(resolved, (scope) => valueTotalsQuery(scope, column), label);
    const data =
        top.data === undefined || totals.data === undefined ? undefined : rankedValuesOf(top.data, totals.data);
    return combineQueryResults(data, [top, totals]);
}

export function useReportMetadata(resolved: Loadable<ResolvedScope>) {
    const hosts = useQueryOn(resolved, hostCountsQuery, 'Hosts');
    const groups = useQueryOn(resolved, submittingGroupCountsQuery, 'Submitting groups');
    const authors = useRankedValues(resolved, COLUMNS.authors, 'Authors');
    const affiliations = useRankedValues(resolved, COLUMNS.affiliations, 'Author affiliations');
    const availability = useMetadataAvailability(resolved);
    return { hosts, groups, authors, affiliations, availability };
}

export type ReportMetadata = ReturnType<typeof useReportMetadata>;
export type ReportData = ReturnType<typeof useReportData>;

export function useReportData(scope: Scope) {
    const resolved = useResolvedScope(scope);
    const spec = useBreakdownSpec(scope);
    const breakdown = useBreakdown(resolved, spec);
    const overTime = useOverTimeRows(resolved, spec.data);
    const map = useMapCounts(scope.where, resolved);
    const metadata = useReportMetadata(resolved);
    const places = map.data?.rows;
    const groups = metadata.groups.data;
    const counts = useMemo(
        () => (places === undefined || groups === undefined ? undefined : summaryOf(places, groups)),
        [places, groups],
    );
    const summary = combineQueryResults(counts, [map, metadata.groups]);
    return { resolved, summary, spec, breakdown, overTime, map, ...metadata };
}
