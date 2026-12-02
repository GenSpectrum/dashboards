import { expect, test } from 'vitest';

import { scopePlan } from './resolve.ts';
import { CATALOG } from '../../domain/catalog.ts';
import { WORLD } from '../../domain/geography.ts';
import type { Scope } from '../../domain/scope.ts';
import { parseSubject } from '../../domain/subject.ts';
import { defined } from '../../test/defined.fixture.ts';
import { HIERARCHY } from '../../test/hierarchy.fixture.ts';

const subject = (key: string) => defined(parseSubject(key, CATALOG), `'${key}' in the catalog`);

const scopeOf = (partial: Partial<Scope>): Scope => ({
    what: subject('pathogen:rsv_a'),
    where: WORLD,
    period: {},
    ...partial,
});

test('a scope that narrows to nothing in particular needs no lookup before it can be written', () => {
    expect(scopePlan([scopeOf({})], CATALOG).queries).toHaveLength(0);
});

test('scopes that need the same values ask for them once', () => {
    const illinois = scopeOf({ where: { level: 'admin1', country: 'USA', admin1: 'Illinois' } });
    const plan = scopePlan([illinois, illinois], CATALOG);

    expect(plan.queries).toHaveLength(1);
    expect(plan.queries[0].render()).toContain('group(by := {geoLocAdmin1}');
});

test('a province is resolved against the spellings the country records', () => {
    const scope = scopeOf({ where: { level: 'admin1', country: 'USA', admin1: 'Illinois' } });
    const plan = scopePlan([scope], CATALOG);
    const rows = [[{ geoLocAdmin1: 'Illinois' }, { geoLocAdmin1: 'IL' }, { geoLocAdmin1: 'Texas' }]];

    expect(() => plan.resolve([[{ wrongColumn: 'IL' }]], HIERARCHY)).toThrow('geoLocAdmin1');
    const [resolved] = plan.resolve(rows, HIERARCHY);

    expect(resolved.filter('rsv_a')?.render()).toBe("geoLocCountry = 'USA' && geoLocAdmin1.in({'Illinois', 'IL'})");
});
