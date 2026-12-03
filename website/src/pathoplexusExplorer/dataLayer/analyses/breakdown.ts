/**
 * The composition of a report: what its sequences are split into (child pathogens, or lineages and other subtypes), and
 * how many sequences each part holds.
 */

import {
    isUnassignedValue,
    normalizeSubtype,
    UNASSIGNED,
    type Hierarchy,
    type LineageTree,
} from '../../domain/lineages.ts';
import type { Scope } from '../../domain/scope.ts';
import {
    childContaining,
    stepsOf,
    isPathogenNode,
    locate,
    parseSubject,
    staticChildren,
    subjectKey,
    subjectLabel,
    withStep,
    type Catalog,
    type PathogenNode,
    type SubtypeLevel,
    type Subject,
} from '../../domain/subject.ts';
import { compareNames } from '../../domain/text.ts';
import { ORGANISM } from '../queries/builders.ts';
import type { ProportionRows } from '../queries/counts.ts';
import { readCount, readOptionalText, readText, type RhydbRow } from '../transport/row.ts';

/** The report that a part links to: the same report narrowed to the part's subject. */
export type SeriesTarget = { what?: Subject };

/** How a report splits its sequences into parts: what the parts are, how a row is assigned to one, and their labels. */
export type BreakdownSpec = {
    /** The parts are values of a subtype column or child pathogens; `whole` keeps all sequences in one part. */
    kind: BreakdownKind;
    title: string;
    /** When a hierarchy is available, a part can include descendants of the assigned value. */
    nested?: boolean;
    /**
     * The lineages between the selected one and the parts. Where all recorded lineages below a lineage lie under
     * one child, the breakdown descends to that child, and each such child joins the path.
     */
    path: readonly string[];
    /** The lineage that the report is about, if it is about one. */
    selected?: string;
    /** The columns that the query groups by. */
    columns: readonly string[];
    /** Whether the query keeps the rows of each pathogen table apart. */
    perTable: boolean;
    /** The key of the part that a grouped row belongs to. */
    classify: (row: RhydbRow) => string;
    label(key: string): string;
    target(key: string): SeriesTarget | undefined;
};

export const BREAKDOWN_KIND = {
    classification: 'classification',
    pathogen: 'pathogen',
    whole: 'whole',
} as const;
export type BreakdownKind = (typeof BREAKDOWN_KIND)[keyof typeof BREAKDOWN_KIND];

type ColumnNeed = { table: string; column: string } | undefined;

/** Marks the key of a part that holds the sequences assigned exactly to a lineage, not to one below it. */
const EXACT_PREFIX = '=';
const WHOLE_KEY = '(all)';

/**
 * The subtype level that a pathogen or subtype report splits by. Within a column that has a lineage tree, the report
 * stays on the same column and goes one lineage deeper; otherwise it moves to the next level of the catalog.
 */
function nextLevel(what: PathogenNode, hierarchy: Hierarchy): SubtypeLevel | undefined {
    const levels = what.pathogen.levels;
    if (what.kind === 'pathogen') {
        return levels[0];
    }
    const last = what.steps[what.steps.length - 1];
    const index = levels.findIndex((level) => level.column === last.column);
    if (index < 0) {
        return undefined;
    }
    const tree = hierarchy(what.pathogen.table, levels[index].column);
    if (tree !== undefined) {
        return levels[index];
    }
    return levels[index + 1];
}

/**
 * The subtype column whose recorded values `resolveBreakdown` needs, or undefined when it needs none. Only a column
 * with a lineage tree needs them, to find the path below the selected lineage.
 */
export function breakdownValuesNeeded(scope: Scope, hierarchy: Hierarchy): ColumnNeed {
    const what = scope.what;
    if (!isPathogenNode(what)) {
        return undefined;
    }
    const level = nextLevel(what, hierarchy);
    if (level === undefined || hierarchy(what.pathogen.table, level.column) === undefined) {
        return undefined;
    }
    return { table: what.pathogen.table, column: level.column };
}

/**
 * The breakdown of a report: every pathogen for all pathogens; child pathogens for a group or a family; the next subtype level for a
 * pathogen or subtype; one whole part when no finer subtype level exists. A lineage within which at most one lineage is
 * recorded, itself included, skips to the next catalog level. `knownValues` are the recorded values of the column that
 * `breakdownValuesNeeded` names.
 */
export function resolveBreakdown(
    scope: Scope,
    catalog: Catalog,
    hierarchy: Hierarchy,
    knownValues: readonly (string | null)[] | undefined,
): BreakdownSpec {
    const what = scope.what;
    switch (what.kind) {
        case 'all':
            return pathogenBreakdown(catalog);
        case 'group':
        case 'family':
            return catalogBreakdown(what, catalog);
        case 'pathogen':
        case 'subtype': {
            const level = nextLevel(what, hierarchy);
            if (level === undefined) {
                return WHOLE;
            }
            const tree = hierarchy(what.pathogen.table, level.column);
            if (tree !== undefined && what.kind === 'subtype') {
                const step = stepsOf(what).find((candidate) => candidate.column === level.column);
                const below =
                    step === undefined
                        ? []
                        : recordedValues(knownValues).filter((value) => tree.isWithin(value, step.value));
                if (step !== undefined && below.length <= 1) {
                    const levels = what.pathogen.levels;
                    const index = levels.indexOf(level);
                    const deeper = levels[index + 1] as SubtypeLevel | undefined;
                    return deeper === undefined
                        ? WHOLE
                        : subtypeBreakdown(what, deeper, hierarchy(what.pathogen.table, deeper.column), undefined);
                }
            }
            return subtypeBreakdown(what, level, tree, knownValues);
        }
    }
}

function recordedValues(values: readonly (string | null)[] | undefined): string[] {
    return (values ?? []).filter((value): value is string => value !== null);
}

/** Splits by the subject's children in the pathogen catalog. */
function catalogBreakdown(what: Subject, catalog: Catalog): BreakdownSpec {
    const children = staticChildren(what, catalog) ?? [];
    return {
        kind: BREAKDOWN_KIND.pathogen,
        title: 'Pathogen',
        path: [],
        columns: [],
        perTable: true,
        classify: (row) => {
            const table = readText(row, ORGANISM);
            const child = childContaining(what, table, catalog);
            return child === undefined ? table : subjectKey(child);
        },
        label: (key) => {
            const node = parseSubject(key, catalog);
            return node === undefined ? key : subjectLabel(node);
        },
        target: (key) => {
            const node = children.find((child) => subjectKey(child) === key);
            return node === undefined ? undefined : { what: node };
        },
    };
}

/**
 * Splits by the values of a subtype column. With a lineage tree, each recorded lineage is rolled up to the child of the
 * deepest lineage on the path, and sequences assigned exactly to the selected lineage or to one on the path get parts
 * of their own.
 */
function subtypeBreakdown(
    what: PathogenNode,
    level: SubtypeLevel,
    tree: LineageTree | undefined,
    knownValues: readonly (string | null)[] | undefined,
): BreakdownSpec {
    const step = stepsOf(what).find((candidate) => candidate.column === level.column);
    const known = recordedValues(knownValues);
    const selected = step === undefined ? undefined : (tree?.canonicalOf(step.value) ?? step.value);
    const path = tree === undefined ? [] : singleChildPath(selected, known, tree);
    const under = tree === undefined ? selected : (path[path.length - 1] ?? selected);
    const onPath = new Set(path);
    return {
        kind: BREAKDOWN_KIND.classification,
        title: level.label,
        nested: tree !== undefined,
        path,
        selected,
        columns: [level.column],
        perTable: false,
        classify: (row) => {
            const recorded = normalizeSubtype(readOptionalText(row, level.column));
            if (recorded === UNASSIGNED || tree === undefined) {
                return recorded;
            }
            const value = tree.canonicalOf(recorded);
            if (value === selected || onPath.has(value)) {
                return `${EXACT_PREFIX}${value}`;
            }
            return tree.rollUp(value, under);
        },
        label: (key) => (key === UNASSIGNED ? 'Unassigned' : (exactLineageOf(key) ?? key)),
        target: (key) =>
            key.startsWith(EXACT_PREFIX) || key === UNASSIGNED
                ? undefined
                : { what: withStep(what, { column: level.column, value: key }) },
    };
}

/** The lineage of a part that holds the sequences assigned exactly to it, or undefined for any other part. */
export function exactLineageOf(key: string): string | undefined {
    return key.startsWith(EXACT_PREFIX) ? key.slice(EXACT_PREFIX.length) : undefined;
}

/**
 * The lineages below `start` (or below the root) that are the only child holding recorded lineages, each below the
 * previous one. A breakdown of RSV-A, for example, starts below A, since every recorded lineage lies under it.
 */
function singleChildPath(start: string | undefined, known: readonly string[], tree: LineageTree): string[] {
    const path: string[] = [];
    let under = start;
    for (let depth = 0; depth < 20; depth++) {
        const within = known.filter(
            (value) =>
                !isUnassignedValue(value) &&
                (under === undefined || (tree.canonicalOf(value) !== under && tree.isWithin(value, under))),
        );
        const roots = new Set(within.map((value) => tree.rollUp(value, under)));
        if (roots.size !== 1) {
            return path;
        }
        const [only] = roots;
        if (!within.some((value) => tree.canonicalOf(value) !== only)) {
            return path;
        }
        under = only;
        path.push(only);
    }
    return path;
}

/** Keeps all sequences of a report in one part, for a subject without a finer level. */
const WHOLE: BreakdownSpec = {
    kind: BREAKDOWN_KIND.whole,
    title: '',
    path: [],
    columns: [],
    perTable: false,
    classify: () => WHOLE_KEY,
    label: () => 'Sequences',
    target: () => undefined,
};

export type Part = {
    key: string;
    label: string;
    n: number;
    target?: SeriesTarget;
    /** Holds the sequences that fit no value: unassigned ones. */
    residual: boolean;
};

/** The parts of a breakdown with their sequence counts, from rows grouped by its columns. Residual parts come last. */
export function partsOf(rows: readonly RhydbRow[], spec: BreakdownSpec): Part[] {
    const totals = new Map<string, number>();
    for (const row of rows) {
        const key = spec.classify(row);
        totals.set(key, (totals.get(key) ?? 0) + readCount(row));
    }
    return [...totals.entries()]
        .map(([key, n]) => ({
            key,
            n,
            label: spec.label(key),
            target: spec.target(key),
            residual: key === UNASSIGNED,
        }))
        .sort((a, b) => Number(a.residual) - Number(b.residual) || b.n - a.n || compareNames(a.label, b.label));
}

/** Splits a location report by individual pathogen. */
function pathogenBreakdown(catalog: Catalog): BreakdownSpec {
    const found = (table: string) => locate(catalog, table);
    return {
        kind: BREAKDOWN_KIND.pathogen,
        title: 'Pathogen',
        path: [],
        columns: [],
        perTable: true,
        classify: (row) => readText(row, ORGANISM),
        label: (key) => found(key)?.pathogen.label ?? key,
        target: (key) => {
            const place = found(key);
            return place === undefined
                ? undefined
                : { what: { kind: 'pathogen', pathogen: place.pathogen, family: place.family, group: place.group } };
        },
    };
}

/** The level that a mutation report splits by: the first catalog level that the report has not fixed. */
export function mutationBreakdownLevel(what: Subject): { column: string; label: string } | undefined {
    if (!isPathogenNode(what)) {
        return undefined;
    }
    const fixed = new Set(what.kind === 'subtype' ? what.steps.map((step) => step.column) : []);
    const level = what.pathogen.levels.find((candidate) => !fixed.has(candidate.column));
    return level === undefined ? undefined : { column: level.column, label: level.label };
}

/**
 * The sequences of one value of a subtype column in a mutation report: `own` with the mutation, `all` with coverage
 * at its position. `what` is the report's subject narrowed to the value, absent for unassigned sequences.
 */
export type LineageCount = {
    value: string;
    own: number;
    all: number;
    what?: Subject;
};

/**
 * The sequences per lineage in `column`, from the rows of a proportion grouped by it, ranked by `own`, unassigned last.
 * A recorded alias counts under the lineage that it names.
 */
export function lineageCounts(
    rows: ProportionRows | undefined,
    column: string | undefined,
    what: Subject,
    hierarchy: Hierarchy,
): LineageCount[] | undefined {
    if (rows === undefined || column === undefined) {
        return undefined;
    }
    const tree = isPathogenNode(what) ? hierarchy(what.pathogen.table, column) : undefined;
    const sum = (rows: readonly RhydbRow[]) => {
        const counts = new Map<string, number>();
        for (const row of rows) {
            const recorded = normalizeSubtype(readOptionalText(row, column));
            const value = recorded === UNASSIGNED || tree === undefined ? recorded : tree.canonicalOf(recorded);
            counts.set(value, (counts.get(value) ?? 0) + readCount(row));
        }
        return counts;
    };
    const own = sum(rows.own);
    return [...sum(rows.all)]
        .map(([value, all]) => ({
            value,
            own: own.get(value) ?? 0,
            all,
            what: value === UNASSIGNED ? undefined : withStep(what, { column, value }),
        }))
        .sort(
            (a, b) =>
                Number(a.value === UNASSIGNED) - Number(b.value === UNASSIGNED) ||
                b.own - a.own ||
                b.all - a.all ||
                compareNames(a.value, b.value),
        );
}
