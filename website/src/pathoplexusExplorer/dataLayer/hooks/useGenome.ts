import { useMemo } from 'react';

import { combineQueryResults, type Loadable } from './queryResult.ts';
import { useRows } from './rhydbQuery.ts';
import { genomeOf, type Genome } from '../../domain/genes.ts';
import { ownReferenceName, referenceName } from '../../domain/reference.ts';
import { pathogenOf, subjectKey, type Subject } from '../../domain/subject.ts';
import type { ReferenceSequences } from '../../domain/variant.ts';
import { referenceSequencesFor } from '../filters/resolve.ts';
import { referenceGenomesQuery, referenceRowsOf, referenceSequencesQuery } from '../queries/referenceGenomes.ts';
import { readText } from '../transport/row.ts';

export function useGenome(what: Subject | undefined, enabled: boolean): Loadable<Genome> {
    const references = useReferenceSequences(what);
    const sequences = references.data;
    const pathogen = what === undefined ? undefined : pathogenOf(what);
    const names =
        !enabled || sequences === undefined || pathogen === undefined
            ? []
            : [...sequences.nucleotide, ...sequences.aminoAcid].map((sequence) =>
                  referenceName(pathogen, sequence.name),
              );
    const symbols = useRows(referenceSequencesQuery(names), 'Reference genome');

    const rows = symbols.data;
    // Locating the genes takes tens of milliseconds for a large genome, so do it once per reference.
    const data = useMemo(
        () =>
            sequences === undefined || pathogen === undefined || rows === undefined
                ? undefined
                : genomeOf(
                      sequences,
                      new Map(
                          rows.flatMap((row) => {
                              const name = ownReferenceName(pathogen, readText(row, 'name'));
                              return name === undefined ? [] : [[name, readText(row, 'sequence')] as const];
                          }),
                      ),
                  ),
        [sequences, pathogen, rows],
    );
    return combineQueryResults(data, [references, symbols]);
}

/** Load names separately because variant resolution does not need the reference symbols. */
export function useReferenceSequences(what: Subject | undefined): Loadable<ReferenceSequences> {
    const rows = useRows(what === undefined ? undefined : referenceGenomesQuery(), 'Mutations');
    // Keep the reference model stable for dependent variant and mutation calculations.
    const loaded = rows.data;
    const sequences = useMemo(
        () =>
            what === undefined || loaded === undefined
                ? undefined
                : referenceSequencesFor(what, referenceRowsOf(loaded)),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- a node is identified by its key
        [loaded, what === undefined ? '' : subjectKey(what)],
    );
    return combineQueryResults(sequences, [rows]);
}
