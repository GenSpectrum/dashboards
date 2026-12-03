/** The reference genomes that the instance holds: their names and types, and the sequences themselves. */

import type { ReferenceRow } from '../../domain/reference.ts';
import { field, str } from '../transport/expression.ts';
import { table, type Relation } from '../transport/relation.ts';
import { readText, type RhydbRow } from '../transport/row.ts';

export function referenceGenomesQuery(): Relation {
    return table('reference_genomes').project(['name', 'type']);
}

export function referenceRowsOf(rows: readonly RhydbRow[]): ReferenceRow[] {
    return rows.map((row) => ({ name: readText(row, 'name'), type: readText(row, 'type') }));
}

export function referenceSequencesQuery(names: readonly string[]): Relation | undefined {
    if (names.length === 0) {
        return undefined;
    }
    return table('reference_genomes')
        .filter(field('name').isIn(names.map(str)))
        .project(['name', 'sequence']);
}
