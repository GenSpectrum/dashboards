import { useMemo } from 'react';

import { useComparisonRows, useProportionOverTime } from './genomics.ts';
import { combineQueryResults, type Loadable } from './queryResult.ts';
import { useLineageHierarchy, useMapCounts, useResolvedScopes } from './resolvedScope.ts';
import { useManyRows, useRows } from './rhydbQuery.ts';
import { useGenome, useReferenceSequences } from './useGenome.ts';
import { useReportMetadata } from './useReportData.ts';
import { outsideGenome, referenceSymbolOf, type Genome, type ReferenceSymbols } from '../../domain/genes.ts';
import type { ReportRef } from '../../domain/reports.ts';
import type { Subject } from '../../domain/subject.ts';
import { parseQuery } from '../../domain/terms.ts';
import {
    insertionsOf,
    mutationsOf,
    singleMutationOf,
    type ReferenceSequences,
    type ResolvedInsertion,
    type ResolvedMutation,
    type ResolvedTerm,
} from '../../domain/variant.ts';
import { areaLevelBelow, hasPlacesBelow, rankComparedAreas } from '../analyses/areas.ts';
import { lineageCounts, mutationBreakdownLevel } from '../analyses/breakdown.ts';
import { mutationCountsOf, coverageRowsOf, type MutationCounts } from '../analyses/positions.ts';
import type { ResolvedScope } from '../filters/resolve.ts';
import { COLUMNS } from '../queries/columns.ts';
import { placeColumns, type ProportionRows } from '../queries/counts.ts';
import { symbolCountsQuery } from '../queries/symbolCounts.ts';
import { sumCounts } from '../transport/row.ts';

/** Position summaries use the mutations. Insertions take part in the filter only. */
export type ResolvedQuery = {
    terms: ResolvedTerm[];
    mutations: ResolvedMutation[];
    insertions: ResolvedInsertion[];
    sequences: ReferenceSequences;
};

/** An invalid query is one that the mutation box cannot produce, so its address does not exist. */
export type QueryResolution = { resolved?: ResolvedQuery; invalid?: true };

export type MutationCheck = {
    resolution: Loadable<QueryResolution>;
    genome: Loadable<Genome>;
    /** Why a position of the query is not on the reference genome, if one is not. */
    beyondGenome: string | undefined;
    /** Whether the query resolves and lies on the genome, once that is known. */
    valid: boolean | undefined;
};

/** Check a mutation query against the pathogen's reference genome before anything is counted for it. */
export function useMutationCheck(what: Subject | undefined, query: string): MutationCheck {
    const resolution = useResolvedQuery(what, query);
    const resolved = resolution.data?.resolved;
    const genome = useGenome(what, resolved !== undefined);
    const beyondGenome = useMemo(
        () => (resolved === undefined || genome.data === undefined ? undefined : outsideGenome(resolved, genome.data)),
        [resolved, genome.data],
    );
    return { resolution, genome, beyondGenome, valid: validity(resolution, genome, beyondGenome) };
}

function validity(
    resolution: Loadable<QueryResolution>,
    genome: Loadable<Genome>,
    beyondGenome: string | undefined,
): boolean | undefined {
    if (resolution.error !== null || genome.error !== null || resolution.data?.invalid === true) {
        return false;
    }
    if (resolution.data?.resolved === undefined || genome.data === undefined) {
        return undefined;
    }
    return beyondGenome === undefined;
}

function useResolvedQuery(what: Subject | undefined, query: string): Loadable<QueryResolution> {
    const references = useReferenceSequences(what);
    const sequences = references.data;
    const data = what === undefined || sequences === undefined ? undefined : resolve(query, sequences);
    return combineQueryResults(data, [references]);
}

function resolve(query: string, sequences: ReferenceSequences): QueryResolution {
    const terms = parseQuery(query, sequences);
    return terms === undefined
        ? { invalid: true }
        : { resolved: { terms, mutations: mutationsOf(terms), insertions: insertionsOf(terms), sequences } };
}

function usePositions(
    all: Loadable<ResolvedScope>,
    resolved: ResolvedQuery | undefined,
    reference: ReferenceSymbols | undefined,
): Loadable<MutationCounts[]> {
    const scope = all.data;
    const mutations = resolved?.mutations ?? [];
    const queries = mutations.map((mutation) =>
        scope?.tables.length !== 1
            ? undefined
            : symbolCountsQuery({
                  table: scope.tables[0],
                  filter: scope.filter(scope.tables[0]),
                  sequence: mutation.sequence,
                  position: mutation.position,
              }),
    );
    const rows = useManyRows(scope === undefined ? undefined : queries, 'Positions');
    const data =
        rows.data === undefined || resolved === undefined
            ? undefined
            : mutations.map((mutation, index) =>
                  mutationCountsOf(
                      mutation,
                      resolved.sequences,
                      rows.data?.[index] ?? [],
                      reference === undefined ? undefined : referenceSymbolOf(reference, mutation),
                  ),
              );
    return combineQueryResults(data, [all, rows]);
}

/** Compute coverage-adjusted proportions only for a query consisting of one mutation. */
function useCoverageByGroup(
    all: Loadable<ResolvedScope>,
    resolved: ResolvedQuery | undefined,
    reference: ReferenceSymbols | undefined,
    by: readonly string[],
    enabled: boolean,
): Loadable<ProportionRows> {
    const scope = all.data;
    const mutation = resolved?.mutations.length === 1 ? resolved.mutations[0] : undefined;
    const query =
        !enabled || mutation === undefined || scope?.tables.length !== 1
            ? undefined
            : symbolCountsQuery({
                  table: scope.tables[0],
                  filter: scope.filter(scope.tables[0]),
                  sequence: mutation.sequence,
                  position: mutation.position,
                  by,
              });
    const rows = useRows(query, 'Carriers by group');
    const from = reference === undefined || mutation === undefined ? undefined : referenceSymbolOf(reference, mutation);
    const data = useMemo(
        () =>
            rows.data === undefined || mutation === undefined
                ? undefined
                : coverageRowsOf(rows.data, mutation, by, from),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `rows` was read for this mutation and scope
        [rows.data, mutation?.sequence, mutation?.position, mutation?.to, from, by.join('|')],
    );
    return combineQueryResults(data, [all, rows]);
}

/**
 * The data of a mutation report. Each proportion compares the sequences with the mutation (`own`) with those of the
 * whole selection (`all`), or, for a query of a single mutation, with the sequences that cover its position.
 */
export function useMutationReportData(options: {
    report: ReportRef & { kind: 'mutations' };
    resolved: ResolvedQuery;
    genome: ReferenceSymbols;
}) {
    const { report, resolved, genome } = options;
    const { what, where, period, query } = report;
    const level = useMemo(() => mutationBreakdownLevel(what), [what]);
    const base = { what, where, period };
    const scopes = useResolvedScopes([{ ...base, variant: query }, base]);
    const own: Loadable<ResolvedScope> = { ...scopes, data: scopes.data?.[0] };
    const all: Loadable<ResolvedScope> = { ...scopes, data: scopes.data?.[1] };
    // A single mutation is compared with the sequences that cover its position, which the selection's counts do not tell.
    const covered = singleMutationOf(resolved.terms) !== undefined;
    const byLevel = useComparisonRows(scopes, covered || level === undefined ? undefined : [level.column], 'Carriers');
    const overTime = useProportionOverTime(scopes, true);
    const positions = usePositions(all, resolved, genome);
    // A province has no areas below it, whose table the selection's counts per place would serve.
    const below = hasPlacesBelow(where);
    const map = useMapCounts(where, own, !covered && below ? all : undefined);
    const metadata = useReportMetadata(own);

    const single = covered ? positions.data?.[0] : undefined;
    const byLineage = useCoverageByGroup(all, resolved, genome, level === undefined ? [] : [level.column], covered);
    const byArea = useCoverageByGroup(all, resolved, genome, placeColumns(where), covered && below);
    const byPeriod = useCoverageByGroup(all, resolved, genome, [COLUMNS.lower, COLUMNS.upper], covered);

    const classification = covered ? byLineage : byLevel;
    const hierarchy = useLineageHierarchy();
    const lineages = useMemo(
        () =>
            hierarchy.data === undefined
                ? undefined
                : lineageCounts(classification.data, level?.column, what, hierarchy.data),
        [classification.data, level, what, hierarchy.data],
    );
    const mapRows = map.data;
    const placeRows = useMemo(
        () =>
            covered
                ? byArea.data
                : mapRows === undefined
                  ? undefined
                  : { own: mapRows.rows, all: mapRows.allRows ?? mapRows.rows },
        [covered, byArea.data, mapRows],
    );
    const areas = useMemo(
        () => rankComparedAreas(areaLevelBelow(where), placeRows, covered),
        [where, placeRows, covered],
    );
    const counted = overTime.data;
    return {
        level,
        positions,
        single,
        covered,
        /** The sequences with the mutation, and those of the selection. */
        totals: counted === undefined ? undefined : { own: sumCounts(counted.own), all: sumCounts(counted.all) },
        proportionOverTime: covered ? byPeriod : overTime,
        lineages: combineQueryResults(lineages, [classification, hierarchy]),
        areas: {
            data:
                areas === undefined || placeRows === undefined
                    ? undefined
                    : { areas, carriers: sumCounts(placeRows.own) },
            error: covered ? byArea.error : map.error,
        },
        map,
        metadata,
        dates: { ...overTime, data: overTime.data?.own },
    };
}
