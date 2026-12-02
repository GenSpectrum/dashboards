/** Which symbol the selected sequences have at one position, so mutations and coverage come from the same query. */

import { compactly, sequences } from './builders.ts';
import { field, type Expr } from '../transport/expression.ts';
import { count } from '../transport/functions.ts';
import type { Relation } from '../transport/relation.ts';

export function symbolCountsQuery(options: {
    table: string;
    filter: Expr | undefined;
    sequence: string;
    position: number;
    by?: readonly string[];
}): Relation {
    const by = options.by ?? [];
    return compactly(
        sequences(options.table)
            .filter(options.filter)
            .map({ symbol: field(options.sequence).at(options.position) })
            .group({ n: count() }, ['symbol', ...by]),
        // Use short aliases for grouped collection dates because a response can contain many distinct ranges.
        { rename: ['symbol', ...by], keep: ['n'] },
    );
}
