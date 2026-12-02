import { expect, test } from 'vitest';

import { COLUMNS } from './columns.ts';
import { rankedValuesOf, rankedValuesQuery, valueTotalsQuery } from './rankedValues.ts';

const dengue = { tables: ['dengue'], filter: () => undefined };
const current = ".filter(versionStatus = 'LATEST_VERSION' && isRevocation = false)";

test('a ranked list asks for the values that a table prints, and separately for what all of them come to', () => {
    expect(rankedValuesQuery(dengue, COLUMNS.authors, 5).render()).toBe(
        `dengue${current}.group(by := {authors}, aggs := {n := count()}).filter(isNotNull(authors)).order(by := {n.desc(), authors}).limit(5)`,
    );
    expect(valueTotalsQuery(dengue, COLUMNS.authors).render()).toBe(
        `dengue${current}.group(by := {authors}, aggs := {n := count()}).map({recorded := isNotNull(authors)}).group(by := {recorded}, aggs := {values := count(), total := sum(n)})`,
    );
});

test('the totals of a ranked list keep the sequences without a value apart', () => {
    expect(
        rankedValuesOf(
            [],
            [
                { recorded: true, values: 551, total: 41339 },
                { recorded: false, values: 1, total: 754 },
            ],
        ),
    ).toEqual({ rows: [], values: 551, total: 41339, unrecorded: 754 });
    expect(rankedValuesOf([], [])).toEqual({ rows: [], values: 0, total: 0, unrecorded: 0 });
});
