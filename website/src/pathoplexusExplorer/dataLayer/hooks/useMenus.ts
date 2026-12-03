/** Count menus under the current period and constraints from levels above the one being offered. */

import { combineQueryResults, type Loadable } from './queryResult.ts';
import { useLineageHierarchy, useResolvedScopes } from './resolvedScope.ts';
import { useManyRows, useRows } from './rhydbQuery.ts';
import { WORLD, type Place } from '../../domain/geography.ts';
import { offeredLevels } from '../../domain/reference.ts';
import type { Period } from '../../domain/scope.ts';
import { pathogenOf, type Pathogen, type Subject } from '../../domain/subject.ts';
import { countryMenu, subtypeValues, truncated, type LevelMenu, type MenuValue } from '../analyses/menus.ts';
import { countryCountsQuery, countsQuery } from '../queries/counts.ts';

export function useCountryMenu(what: Subject, period: Period): Loadable<MenuValue[]> {
    const scoped = useResolvedScopes([{ what, where: WORLD, period }]);
    const entry = scoped.data?.[0];
    const query = entry === undefined || entry.tables.length === 0 ? undefined : countryCountsQuery(entry);
    const rows = useRows(query, 'Report bar');
    const data = rows.data === undefined ? undefined : countryMenu(rows.data);
    return combineQueryResults(data, [scoped, rows]);
}

export function useLevelMenus(what: Subject | undefined, period: Period, where: Place): Loadable<LevelMenu[]> {
    const hierarchy = useLineageHierarchy();
    const pathogen: Pathogen | undefined = pathogenOf(what);
    const levels = pathogen === undefined || what === undefined ? [] : offeredLevels(pathogen, what);
    const chosen = new Map(
        (what?.kind === 'subtype' ? what.steps : []).map((step) => [step.column, step.value] as const),
    );
    const scopes =
        what === undefined ? [] : levels.map((_, index) => ({ what: truncated(what, levels, index), where, period }));
    const resolved = useResolvedScopes(scopes);
    const queries = (resolved.data ?? []).map((entry, index) =>
        entry.tables.length === 0 ? undefined : countsQuery(entry, [levels[index].column]),
    );
    const rows = useManyRows(resolved.data === undefined ? undefined : queries, 'Report bar');
    const found = rows.data;
    const trees = hierarchy.data;
    // The menus keep their place and their choices while their values load.
    const data =
        pathogen === undefined
            ? undefined
            : levels.map((level, index) => ({
                  column: level.column,
                  label: level.label,
                  chosen: chosen.get(level.column),
                  values:
                      found === undefined || trees === undefined
                          ? []
                          : subtypeValues(found[index] ?? [], level.column, trees(pathogen.table, level.column)),
              }));
    return combineQueryResults(data, [hierarchy, resolved, rows]);
}
