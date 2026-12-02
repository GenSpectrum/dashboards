import { useMemo } from 'react';

import { combineQueryResults, readQueryData, type Loadable } from './queryResult.ts';
import { useManyRows, useRows } from './rhydbQuery.ts';
import { CATALOG } from '../../domain/catalog.ts';
import { reportPeriod } from '../../domain/dates.ts';
import { WORLD, type Place } from '../../domain/geography.ts';
import type { Hierarchy } from '../../domain/lineages.ts';
import { hasVariant, type Scope } from '../../domain/scope.ts';
import { ALL, subtypeColumns, subjectKey, type Subject } from '../../domain/subject.ts';
import {
    breakdownValuesNeeded,
    partsOf,
    resolveBreakdown,
    type BreakdownSpec,
    type Part,
} from '../analyses/breakdown.ts';
import { scopePlan, type ResolvedScope } from '../filters/resolve.ts';
import { valuesOf, valuesQuery } from '../queries/columnValues.ts';
import { countsQuery, datedCountsQuery, placeCountsQuery, totalCountQuery } from '../queries/counts.ts';
import { hierarchyOf, lineageDefinitionsQuery } from '../queries/lineageDefinitions.ts';
import type { Queryable } from '../transport/relation.ts';
import { sumCounts, type RhydbRow } from '../transport/row.ts';

export function useResolvedScope(scope: Scope): Loadable<ResolvedScope> {
    const many = useResolvedScopes([scope]);
    return { ...many, data: many.data?.[0] };
}

/** Fetch definitions for all subtype columns in one query. */
export function useLineageHierarchy(): Loadable<Hierarchy> {
    const query = useMemo(() => lineageDefinitionsQuery(subtypeColumns(CATALOG)), []);
    return useRows(query, 'Lineage definitions', hierarchyOf);
}

/**
 * Whether the report bar's pickers offer a report's subject and place. A subtype is offered when sequences of its table
 * are assigned to it; a country or a province when sequences of any pathogen are recorded there; both at any place and
 * time. Undefined until known.
 */
export function useReportExists(what: Subject | undefined, where: Place): boolean | undefined {
    const subtype = what?.kind === 'subtype' ? what : undefined;
    const placed = where.level === 'country' || where.level === 'admin1';
    const scopes = [
        ...(subtype === undefined ? [] : [{ what: subtype, where: WORLD, period: {} }]),
        ...(placed ? [{ what: ALL, where, period: {} }] : []),
    ];
    const resolved = useResolvedScopes(scopes);
    const counted = useManyRows(
        resolved.data === undefined ? undefined : resolved.data.map(totalCountQuery),
        'Report bar',
    );
    if (scopes.length === 0) {
        return true;
    }
    return counted.data === undefined ? undefined : counted.data.every((rows) => sumCounts(rows ?? []) > 0);
}

/** Resolve the shared lookups once for scopes that are compared. */
export function useResolvedScopes(scopes: readonly Scope[]): Loadable<ResolvedScope[]> {
    const key = JSON.stringify(scopes.map(scopeKeyOf));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key covers each scope's filter inputs
    const plan = useMemo(() => scopePlan(scopes, CATALOG), [key]);
    const result = useManyRows(plan.queries, 'Scope');
    const hierarchy = useLineageHierarchy();
    const rows = result.data;
    const found = hierarchy.data;
    const resolved = useMemo(
        () =>
            readQueryData(() => {
                if (rows === undefined || found === undefined) return undefined;
                return plan.resolve(
                    rows.map((entry) => entry ?? []),
                    found,
                );
            }),
        [rows, found, plan],
    );
    return combineQueryResults(resolved.data, [result, hierarchy, resolved]);
}

function scopeKeyOf(scope: Scope) {
    return {
        what: subjectKey(scope.what),
        except: scope.except === undefined ? undefined : subjectKey(scope.except),
        where: scope.where,
        period: reportPeriod(scope.period),
        variant: hasVariant(scope) ? scope.variant.trim() : undefined,
    };
}

export function useQueryOn(
    resolved: Loadable<ResolvedScope>,
    build: (scope: ResolvedScope) => Queryable | undefined,
    label: string,
): Loadable<RhydbRow[]> {
    const rows = useRows(resolved.data === undefined ? undefined : build(resolved.data), label);
    return combineQueryResults(rows.data, [resolved, rows]);
}

export function useBreakdownSpec(scope: Scope): Loadable<BreakdownSpec> {
    const hierarchy = useLineageHierarchy();
    const trees = hierarchy.data;
    const need = useMemo(() => (trees === undefined ? undefined : breakdownValuesNeeded(scope, trees)), [scope, trees]);
    const values = useRows(
        need === undefined ? undefined : valuesQuery([need.table], need.column),
        'Breakdown',
        (rows) => (need === undefined ? undefined : valuesOf(rows, need.column)),
    );
    const data = useMemo(
        () =>
            trees === undefined || (need !== undefined && values.data === undefined)
                ? undefined
                : resolveBreakdown(scope, CATALOG, trees, values.data),
        [scope, values.data, need, trees],
    );
    return combineQueryResults(data, [values, hierarchy]);
}

export function useBreakdown(resolved: Loadable<ResolvedScope>, spec: Loadable<BreakdownSpec>): Loadable<Part[]> {
    const specData = spec.data;
    const result = useQueryOn(
        resolved,
        (scope) =>
            specData === undefined ? undefined : countsQuery(scope, specData.columns, { perTable: specData.perTable }),
        'Breakdown',
    );
    const data = useMemo(
        () =>
            result.data === undefined || specData === undefined
                ? undefined
                : partsOf(result.data, specData).filter((part) => part.n > 0),
        [result.data, specData],
    );
    return combineQueryResults(data, [spec, result]);
}

export function useOverTimeRows(resolved: Loadable<ResolvedScope>, spec: BreakdownSpec | undefined) {
    return useQueryOn(
        resolved,
        (scope) => (spec === undefined ? undefined : datedCountsQuery(scope, spec.columns, spec.perTable)),
        'Over time',
    );
}

/** The sequences per place, and per place those of the whole selection (`all`) where they are compared with it. */
export function useMapCounts(
    where: Place,
    resolved: Loadable<ResolvedScope>,
    all?: Loadable<ResolvedScope>,
): Loadable<{ rows: RhydbRow[]; allRows: RhydbRow[] | undefined }> {
    const build = (scope: ResolvedScope) => placeCountsQuery(where, scope);
    const own = useQueryOn(resolved, build, 'Map');
    const whole = useQueryOn(all ?? EMPTY, build, 'Map');
    const data =
        own.data === undefined || (all !== undefined && whole.data === undefined)
            ? undefined
            : { rows: own.data, allRows: whole.data };
    return combineQueryResults(data, [own, whole]);
}

const EMPTY: Loadable<ResolvedScope> = { data: undefined, isLoading: false, error: null };
