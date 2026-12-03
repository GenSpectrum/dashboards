/**
 * The mutations section of a lineage report: the mutations common in the lineage, and those that set it apart from
 * the rest of its parent.
 */

import { calledCount } from './positions.ts';
import { displayNameOf, sequenceRank } from '../../domain/reference.ts';
import type { Subject } from '../../domain/subject.ts';
import { compareNames } from '../../domain/text.ts';
import { MUTATION_KIND, type ReferenceSequences } from '../../domain/variant.ts';
import { readCount, readNumber, readText, type RhydbRow } from '../transport/row.ts';

/** A mutation in more than this proportion of the lineage is common in it. */
export const COMMON = 0.5;
/** A mutation in at least this proportion of the lineage, and in fewer than `PARENT_MAX` of the rest of its parent, sets the lineage apart. */
export const DEFINING = 0.8;
export const PARENT_MAX = 0.2;

/** How often a mutation occurs in a selection, with the LAPIS fields of a mutation profile row. */
export type Observation = { proportion: number; count: number; coverage: number };

export type Mutation = {
    /** Identifies the mutation across profiles: its sequence, position and symbol. */
    key: string;
    sequenceName: string;
    display: string;
    position: number;
    from: string;
    to: string;
};

export function mutationOf(row: RhydbRow, sequences: ReferenceSequences): Mutation {
    const sequenceName = readText(row, 'sequenceName');
    const display = displayNameOf(sequences, sequenceName);
    const position = readNumber(row, 'position');
    const from = readText(row, 'mutationFrom');
    const to = readText(row, 'mutationTo');
    return {
        key: `${sequenceName}:${position}${to}`,
        sequenceName,
        display,
        position,
        from,
        to,
    };
}

export function observationOf(row: RhydbRow): Observation {
    return {
        proportion: readNumber(row, 'proportion'),
        count: readCount(row, 'count'),
        coverage: readCount(row, 'coverage'),
    };
}

export type CommonMutation = Mutation &
    Observation & {
        /** Jaccard similarity of the lineage and carriers of the mutation, over the report's pathogen scope. */
        jaccard?: number;
    };

export type LineageMutations = {
    common: CommonMutation[];
    totals: { nucleotide: number; aminoAcid: number };
    /** Set where the lineage is compared with its parent: the parent, and the mutations that set the lineage apart. */
    comparison?: { parent: Subject; defining: Mutation[] };
};

/**
 * The figures of a lineage's mutations section, from the lineage's amino acid and nucleotide profiles, the counts of
 * its mutations in the wider scope (`wider`, absent where the lineage is itself the wider scope) and, where the lineage
 * is compared with its parent, the parent's side of the comparison.
 */
export function lineageMutationsOf(options: {
    own: readonly RhydbRow[];
    nucleotides: readonly RhydbRow[];
    parent: (Comparison & { subject: Subject }) | undefined;
    wider: readonly RhydbRow[] | undefined;
    total: number;
    sequences: ReferenceSequences;
}): LineageMutations {
    const { own, nucleotides, parent, wider, total, sequences } = options;
    const widerCounts = new Map(
        (wider ?? []).map((row) => [mutationOf(row, sequences).key, observationOf(row).count] as const),
    );
    const rank = sequenceRank(sequences);
    return {
        common: commonOf(own, sequences, widerCounts, total).sort(
            (a, b) =>
                (b.jaccard ?? 0) - (a.jaccard ?? 0) ||
                b.proportion - a.proportion ||
                (rank.get(a.sequenceName) ?? 0) - (rank.get(b.sequenceName) ?? 0) ||
                a.position - b.position,
        ),
        totals: { nucleotide: commonCount(nucleotides), aminoAcid: commonCount(own) },
        comparison:
            parent === undefined
                ? undefined
                : { parent: parent.subject, defining: definingMutations(own, parent, sequences) },
    };
}

/**
 * The parent's side of the comparison: its profile, which lists only mutations above the query floor, and the symbols
 * of its sequences at the positions of the lineage's mutations that its profile lacks (see `positionsToCover`), as rows
 * grouped by symbol, one list per position.
 */
export type Comparison = {
    profile: readonly RhydbRow[];
    positions: readonly SequencePosition[];
    symbols: readonly (readonly RhydbRow[])[];
};

export type SequencePosition = { sequenceName: string; position: number };

/**
 * The positions of the lineage's mutations at or above `DEFINING` that its parent's profile lacks. Below the query floor in the
 * parent, such a mutation counts as absent there only where some of the parent's sequences cover its position.
 */
export function positionsToCover(
    own: readonly RhydbRow[],
    parentProfile: readonly RhydbRow[],
    sequences: ReferenceSequences,
): SequencePosition[] {
    const listed = new Set(parentProfile.map((row) => mutationOf(row, sequences).key));
    const positions = new Map<string, SequencePosition>();
    for (const row of own) {
        const mutation = mutationOf(row, sequences);
        if (observationOf(row).proportion >= DEFINING && !listed.has(mutation.key)) {
            positions.set(positionKey(mutation), { sequenceName: mutation.sequenceName, position: mutation.position });
        }
    }
    return [...positions.values()];
}

function positionKey(position: SequencePosition): string {
    return `${position.sequenceName}:${position.position}`;
}

/**
 * The mutations in at least `DEFINING` of the lineage and in fewer than `PARENT_MAX` of the rest of its parent, among
 * the parent's sequences that cover the position. A mutation whose position no sequence of the parent covers is not
 * compared, and so not listed. Ordered by how much more often the lineage has the mutation than its parent.
 */
export function definingMutations(
    own: readonly RhydbRow[],
    parent: Comparison,
    sequences: ReferenceSequences,
): Mutation[] {
    const inParent = new Map(parent.profile.map((row) => [mutationOf(row, sequences).key, observationOf(row)]));
    const coverage = new Map(
        parent.positions.map((position, index) => [
            positionKey(position),
            calledCount(parent.symbols[index] ?? [], MUTATION_KIND.aminoAcid),
        ]),
    );
    const rank = sequenceRank(sequences);
    return own
        .flatMap((row) => {
            const mutation = mutationOf(row, sequences);
            const proportion = observationOf(row).proportion;
            const listed = inParent.get(mutation.key);
            const compared = listed !== undefined || (coverage.get(positionKey(mutation)) ?? 0) > 0;
            const parentProportion = listed?.proportion ?? 0;
            return proportion >= DEFINING && compared && parentProportion < PARENT_MAX
                ? [{ ...mutation, difference: proportion - parentProportion }]
                : [];
        })
        .sort((a, b) =>
            Math.abs(b.difference - a.difference) > 1e-9
                ? b.difference - a.difference
                : (rank.get(a.sequenceName) ?? 0) - (rank.get(b.sequenceName) ?? 0) ||
                  a.position - b.position ||
                  compareNames(a.key, b.key),
        )
        .map(({ difference: _, ...mutation }) => mutation);
}

/** Leave a margin below the computed minimum to account for rounding. */
const FLOOR_MARGIN = 0.99;

/** Bound the mutation frequency by the smallest carrier count in the lineage divided by the wider sequence count. */
export function baselineFloor(
    rows: readonly RhydbRow[] | undefined,
    baseTotal: number | undefined,
): number | undefined {
    if (rows === undefined || baseTotal === undefined) {
        return undefined;
    }
    let rarest = Infinity;
    for (const row of rows) {
        const observed = observationOf(row);
        if (observed.proportion > COMMON) {
            rarest = Math.min(rarest, observed.count);
        }
    }
    if (!Number.isFinite(rarest) || baseTotal <= 0) {
        return 1;
    }
    return Math.max(0, Math.min(1, (rarest / baseTotal) * FLOOR_MARGIN));
}

/**
 * The mutations that more than half of the lineage's sequences have. `widerCounts` holds, per mutation, the sequences
 * of the wider scope (the pathogen as chosen in the menu) that have it. A mutation without a wider count has no
 * Jaccard index, which happens when the lineage is itself the wider scope.
 */
export function commonOf(
    rows: readonly RhydbRow[],
    sequences: ReferenceSequences,
    widerCounts: ReadonlyMap<string, number>,
    total: number,
): CommonMutation[] {
    return rows.flatMap((row) => {
        const observed = observationOf(row);
        if (observed.proportion <= COMMON) {
            return [];
        }
        const mutation = mutationOf(row, sequences);
        const wider = widerCounts.get(mutation.key);
        const union = wider === undefined ? 0 : total + wider - observed.count;
        return [{ ...mutation, ...observed, jaccard: union <= 0 ? undefined : observed.count / union }];
    });
}

function commonCount(rows: readonly RhydbRow[]): number {
    return rows.filter((row) => observationOf(row).proportion > COMMON).length;
}
