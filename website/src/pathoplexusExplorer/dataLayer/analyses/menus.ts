/** The menus of the report bar: the values that its pickers offer, and whether an address names values they offer. */

import { countryCounts } from './summary.ts';
import { compareSubtypes, isUnassignedValue, UNASSIGNED, type LineageTree } from '../../domain/lineages.ts';
import { keepSteps, type SubtypeStep, type Subject } from '../../domain/subject.ts';
import { compareNames } from '../../domain/text.ts';
import { readCount, readOptionalText, type RhydbRow } from '../transport/row.ts';

export type MenuValue = {
    value: string;
    label: string;
    n: number;
};

export type LevelMenu = { column: string; label: string; chosen?: string; values: MenuValue[] };

/** Whether a subject names a placeholder of an unassigned value, which no picker offers. */
export function namesPlaceholder(steps: readonly SubtypeStep[]): boolean {
    return steps.some((step) => step.value === UNASSIGNED || isUnassignedValue(step.value));
}

/** The subject with only the levels above the one at `index`, which a menu of that level is counted under. */
export function truncated(what: Subject, levels: readonly { column: string }[], index: number): Subject {
    const above = new Set(levels.slice(0, index).map((level) => level.column));
    return keepSteps(what, (step) => above.has(step.column));
}

/** The values of a level's menu, with descendants included in a count where the column has a lineage tree. */
export function subtypeValues(rows: readonly RhydbRow[], column: string, tree: LineageTree | undefined): MenuValue[] {
    const counts = new Map<string, number>();
    for (const row of rows) {
        const recorded = readOptionalText(row, column);
        if (recorded === null || isUnassignedValue(recorded)) {
            continue;
        }
        const value = tree?.canonicalOf(recorded) ?? recorded;
        counts.set(value, (counts.get(value) ?? 0) + readCount(row));
    }
    const totals = new Map(counts);
    for (const [value, n] of counts) {
        for (const ancestor of tree?.ancestorsOf(value) ?? []) {
            totals.set(ancestor, (totals.get(ancestor) ?? 0) + n);
        }
    }
    return [...totals.entries()]
        .filter(([, n]) => n > 0)
        .map(([value, n]) => ({ value, label: value, n }))
        .sort((a, b) => b.n - a.n || compareSubtypes(a.value, b.value));
}

/** The countries of the place menu, the most frequent first. */
export function countryMenu(rows: readonly RhydbRow[]): MenuValue[] {
    return [...countryCounts(rows)]
        .map(([value, n]) => ({ value, label: value, n }))
        .sort((a, b) => b.n - a.n || compareNames(a.value, b.value));
}
