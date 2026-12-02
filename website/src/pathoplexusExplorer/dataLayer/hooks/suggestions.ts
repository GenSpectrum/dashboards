import { combineQueryResults, type Loadable } from './queryResult.ts';
import { useResolvedScopes } from './resolvedScope.ts';
import { useRows } from './rhydbQuery.ts';
import type { Place } from '../../domain/geography.ts';
import type { Period } from '../../domain/scope.ts';
import { isPathogenNode, type Subject } from '../../domain/subject.ts';
import { compareNames } from '../../domain/text.ts';
import { MUTATION_KIND, mutationLabel, type MutationKind, type ReferenceSequences } from '../../domain/variant.ts';
import { mutationOf, observationOf } from '../analyses/mutations.ts';
import { mutationProfileQuery, REPORT_FLOOR } from '../queries/mutationProfile.ts';
import type { RhydbRow } from '../transport/row.ts';

const NUCLEOTIDE_FLOOR = 0.1;

export type Suggestion = { value: string; proportion: number };

export function useMutationSuggestions(options: {
    what: Subject | undefined;
    where: Place;
    period: Period;
    sequences: ReferenceSequences | undefined;
    nucleotides: boolean;
}): Loadable<Suggestion[]> {
    const { what, where, period, sequences, nucleotides } = options;
    const resolved = useResolvedScopes(isPathogenNode(what) ? [{ what, where, period }] : []);
    const scope = sequences === undefined ? undefined : resolved.data?.[0];
    const table = scope?.tables.length === 1 ? scope.tables[0] : undefined;

    const profile = (kind: MutationKind, minProportion: number, wanted: boolean) =>
        table === undefined || scope === undefined || !wanted
            ? undefined
            : mutationProfileQuery({ tableName: table, filter: scope.filter(table), request: { kind, minProportion } });
    const aminoAcid = useRows(profile(MUTATION_KIND.aminoAcid, REPORT_FLOOR, true), 'Mutation suggestions');
    const nucleotide = useRows(
        profile(MUTATION_KIND.nucleotide, NUCLEOTIDE_FLOOR, nucleotides),
        'Mutation suggestions',
    );

    const data =
        sequences === undefined || aminoAcid.data === undefined
            ? undefined
            : [...suggestionsOf(aminoAcid.data, sequences), ...suggestionsOf(nucleotide.data ?? [], sequences)].sort(
                  (a, b) => b.proportion - a.proportion || compareNames(a.value, b.value),
              );
    return combineQueryResults(data, [resolved, aminoAcid, nucleotide]);
}

function suggestionsOf(rows: readonly RhydbRow[], sequences: ReferenceSequences): Suggestion[] {
    return rows.map((row) => ({
        value: mutationLabel(mutationOf(row, sequences)),
        proportion: observationOf(row).proportion,
    }));
}
