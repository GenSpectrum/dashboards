import { expect, test } from 'vitest';

import { ReportPageStateHandler } from './ReportPageStateHandler.ts';
import { parseParams } from '../reportAddress.ts';
import { KIND_PATHS } from '../reportKinds.ts';

const state = (search: string) => parseParams(new URLSearchParams(search));

test('switching to a virus report shows the pathogen that a lineage lies in', () => {
    expect(new ReportPageStateHandler('lineage').urlForKind('virus', state('what=pathogen:rsv_b/lineage=B.D'))).toBe(
        `${KIND_PATHS.virus}?what=pathogen%3Arsv_b`,
    );
});

test('switching to a lineage report from a family names no subject, and writes the bare path', () => {
    expect(new ReportPageStateHandler('virus').urlForKind('lineage', state('what=family:rsv'))).toBe(
        KIND_PATHS.lineage,
    );
});

test('switching to a mutation report keeps the pathogen, not a lineage, and the query', () => {
    expect(
        new ReportPageStateHandler('lineage').urlForKind(
            'mutations',
            state('what=pathogen:rsv_a/lineage=A.D&q=F:K68N'),
        ),
    ).toBe(`${KIND_PATHS.mutations}?what=pathogen%3Arsv_a&q=F%3AK68N`);
});
