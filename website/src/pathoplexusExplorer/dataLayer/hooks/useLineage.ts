import { useMemo } from 'react';

import { useMutationProfiles, useProportionOverTime } from './genomics.ts';
import { combineQueryResults, type Loadable } from './queryResult.ts';
import { useLineageHierarchy, useResolvedScopes } from './resolvedScope.ts';
import { useManyRows } from './rhydbQuery.ts';
import { useReferenceSequences } from './useGenome.ts';
import type { Place } from '../../domain/geography.ts';
import { comparableParentOf, hasMutationProfile } from '../../domain/reference.ts';
import type { Period } from '../../domain/scope.ts';
import { isPathogenNode, proportionBaseOf, type Subject } from '../../domain/subject.ts';
import { MUTATION_KIND } from '../../domain/variant.ts';
import {
    baselineFloor,
    COMMON,
    lineageMutationsOf,
    positionsToCover,
    type LineageMutations,
} from '../analyses/mutations.ts';
import { totalCountQuery, type ProportionRows } from '../queries/counts.ts';
import { REPORT_FLOOR } from '../queries/mutationProfile.ts';
import { symbolCountsQuery } from '../queries/symbolCounts.ts';
import { sumCounts } from '../transport/row.ts';

export function useLineageMutations(options: {
    what: Subject;
    where: Place;
    period: Period;
}): Loadable<LineageMutations> {
    const { what, where, period } = options;
    const hierarchy = useLineageHierarchy();
    // Wait for lineage definitions before choosing a comparison group.
    const trees = hierarchy.data;
    const parent = useMemo(() => (trees === undefined ? undefined : comparableParentOf(what, trees)), [what, trees]);
    const profiled = hasMutationProfile(what);
    const base = proportionBaseOf(what);
    // Use the same place and collection period for all comparisons. The parent excludes the lineage itself.
    const scopes = [
        { what, where, period },
        ...(parent === undefined ? [] : [{ what: parent, where, period, except: what }]),
        ...(base === undefined ? [] : [{ what: base, where, period }]),
    ];
    const parentIndex = parent === undefined ? -1 : 1;
    const baseIndex = base === undefined ? -1 : scopes.length - 1;
    const resolved = useResolvedScopes(scopes);
    const references = useReferenceSequences(profiled ? what : undefined);
    const sequences = references.data;
    const table = isPathogenNode(what) ? what.pathogen.table : undefined;
    const ready = profiled && sequences !== undefined;
    const profiles = useMutationProfiles(
        resolved,
        { kind: MUTATION_KIND.aminoAcid, minProportion: REPORT_FLOOR },
        ready,
        scopes.map((_, index) => index !== baseIndex),
    );
    const counted = useManyRows(
        [0, baseIndex].map((index) =>
            !ready || index < 0 || resolved.data === undefined ? undefined : totalCountQuery(resolved.data[index]),
        ),
        'Lineage sequences',
    );
    const total = counted.data?.[0] === undefined ? undefined : sumCounts(counted.data[0]);
    const baseTotal = counted.data?.[1] === undefined ? undefined : sumCounts(counted.data[1]);
    /** Set the wider query's minimum proportion low enough to include every mutation listed for the lineage. */
    const floor = useMemo(() => baselineFloor(profiles.data?.[0], baseTotal), [profiles.data, baseTotal]);
    const baseline = useMutationProfiles(
        resolved,
        { kind: MUTATION_KIND.aminoAcid, minProportion: floor ?? 0 },
        ready && baseIndex >= 0 && floor !== undefined,
        scopes.map((_, index) => index === baseIndex),
    );
    const nucleotides = useMutationProfiles(
        resolved,
        { kind: MUTATION_KIND.nucleotide, minProportion: COMMON },
        ready,
        scopes.map((_, index) => index === 0),
    );
    const own = profiles.data?.[0];
    const parentProfile = parentIndex < 0 ? undefined : profiles.data?.[parentIndex];
    const toCover = useMemo(
        () =>
            own === undefined || parentProfile === undefined || sequences === undefined
                ? undefined
                : positionsToCover(own, parentProfile, sequences),
        [own, parentProfile, sequences],
    );
    const parentScope = parentIndex < 0 ? undefined : resolved.data?.[parentIndex];
    const symbols = useManyRows(
        table === undefined || parentScope === undefined
            ? []
            : (toCover ?? []).map(({ sequenceName, position }) =>
                  symbolCountsQuery({ table, filter: parentScope.filter(table), sequence: sequenceName, position }),
              ),
        'Mutation profile',
    );

    const data = useMemo((): LineageMutations | undefined => {
        if (
            sequences === undefined ||
            own === undefined ||
            nucleotides.data === undefined ||
            total === undefined ||
            (baseIndex >= 0 && baseline.data === undefined) ||
            (parentIndex >= 0 && (parentProfile === undefined || toCover === undefined || symbols.data === undefined))
        ) {
            return undefined;
        }
        return lineageMutationsOf({
            own,
            nucleotides: nucleotides.data[0] ?? [],
            parent:
                parent === undefined || parentProfile === undefined || toCover === undefined
                    ? undefined
                    : {
                          subject: parent,
                          profile: parentProfile,
                          positions: toCover,
                          symbols: toCover.map((_, index) => symbols.data?.[index] ?? []),
                      },
            wider: baseIndex < 0 ? undefined : baseline.data?.[baseIndex],
            total,
            sequences,
        });
    }, [
        sequences,
        own,
        parent,
        parentProfile,
        toCover,
        symbols.data,
        baseline.data,
        nucleotides.data,
        total,
        parentIndex,
        baseIndex,
    ]);
    return combineQueryResults(data, [
        hierarchy,
        resolved,
        references,
        profiles,
        baseline,
        nucleotides,
        counted,
        symbols,
    ]);
}

export function useLineageProportion(options: {
    what: Subject;
    where: Place;
    period: Period;
}): Loadable<ProportionRows> {
    const { what, where, period } = options;
    const base = proportionBaseOf(what);
    const scopes = [{ what, where, period }, ...(base === undefined ? [] : [{ what: base, where, period }])];
    const resolved = useResolvedScopes(scopes);
    return useProportionOverTime(resolved, base !== undefined);
}
