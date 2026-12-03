import { expect, test } from 'vitest';

/* eslint-disable @typescript-eslint/naming-convention -- the keys are lineage names */

import { DEFINITION_COLUMN, DEFINITION_JSON, hierarchyOf } from './lineageDefinitions.ts';

test('a lineage definition the instance holds becomes the hierarchy that a filter uses', () => {
    const hierarchy = hierarchyOf([
        {
            [DEFINITION_COLUMN]: 'rsv_a_lineage',
            [DEFINITION_JSON]: JSON.stringify({ 'A.D': { parents: ['A.3'] }, 'A.3': {} }),
        },
    ]);

    expect(hierarchy('rsv_a', 'lineage')?.ancestorsOf('A.D')).toEqual(['A.3']);
    expect(hierarchy('mpox', 'clade')).toBeUndefined();
});

test('a definition that is not readable is reported rather than passed on as an empty hierarchy', () => {
    for (const written of ['not json', JSON.stringify({ 'A.D': { parents: 'A.3' } }), JSON.stringify(['A.D'])]) {
        expect(() => hierarchyOf([{ [DEFINITION_COLUMN]: 'rsv_a_lineage', [DEFINITION_JSON]: written }])).toThrow(
            'could not be read',
        );
    }
});
