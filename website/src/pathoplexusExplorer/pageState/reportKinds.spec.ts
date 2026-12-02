import { expect, test } from 'vitest';

import { partHref, scopeLine } from './reportKinds.ts';
import { CATALOG } from '../domain/catalog.ts';
import { WORLD } from '../domain/geography.ts';
import { ALL, parseSubject } from '../domain/subject.ts';
import { defined } from '../test/defined.fixture.ts';

const WRITTEN_ON = '2026-11-19';

const worldwide = (from?: string, to?: string) =>
    scopeLine({ kind: 'location', where: WORLD, period: { from, to } }, WRITTEN_ON);

test('a period with both ends names both of them', () => {
    expect(worldwide('2016-11-19', '2017-01-02')).toBe('collected between 19 November 2016 and 2 January 2017');
});

test('a period open at its end names the day that the report is written', () => {
    expect(worldwide('2016-11-19')).toBe('collected between 19 November 2016 and 19 November 2026');
});

test('a period open at its start names its end alone', () => {
    expect(worldwide(undefined, '2017-01-02')).toBe('collected up to 2 January 2017');
});

test('a report over every collection date says so', () => {
    expect(worldwide()).toBe('all collection dates');
});

test('a part links to the report on its subject: a virus report for a menu entry, a lineage report otherwise', () => {
    const href = (key: string) => partHref(defined(parseSubject(key, CATALOG), key), WORLD, {});
    expect(href('pathogen:mpox')).toBe('/pathoplexus-explorer/reports/virus?what=pathogen%3Ampox');
    expect(href('pathogen:dengue/serotype=DENV-1')).toBe(
        '/pathoplexus-explorer/reports/virus?what=pathogen%3Adengue%2Fserotype%3DDENV-1',
    );
    expect(href('pathogen:rsv_a/lineage=A.D')).toBe(
        '/pathoplexus-explorer/reports/lineage?what=pathogen%3Arsv_a%2Flineage%3DA.D',
    );
    expect(partHref(ALL, WORLD, {})).toBeUndefined();
    expect(partHref(undefined, WORLD, {})).toBeUndefined();
});
