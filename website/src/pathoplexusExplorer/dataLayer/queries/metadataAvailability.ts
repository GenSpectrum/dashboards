/** How many sequences record each metadata field, counted in one grouped query. Placeholders count as recorded. */

import { AGGREGATE, groupAcross, type Selected } from './builders.ts';
import { METADATA_FIELDS } from '../../mappingData/metadataFields.ts';
import type { Relation } from '../transport/relation.ts';

/** The name under which the response holds the count of `METADATA_FIELDS[index]`. */
export function availabilityKey(index: number): string {
    return `field${index}`;
}

export function metadataAvailabilityQuery({ tables, filter }: Selected): Relation {
    return groupAcross({
        tables,
        filter,
        columns: [],
        aggregates: {
            n: { op: AGGREGATE.count },
            ...Object.fromEntries(
                METADATA_FIELDS.map((field, index) => [
                    availabilityKey(index),
                    { op: AGGREGATE.countOf, column: field.column },
                ]),
            ),
        },
    });
}
