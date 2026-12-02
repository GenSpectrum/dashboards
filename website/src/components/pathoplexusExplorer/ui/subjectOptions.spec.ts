import { describe, expect, it } from 'vitest';

import { subjectOptions, subjectValue } from './subjectOptions.ts';
import { CATALOG } from '../../../pathoplexusExplorer/domain/catalog.ts';
import { isPathogenNode, parseSubject, withLevel } from '../../../pathoplexusExplorer/domain/subject.ts';
import { defined } from '../../../pathoplexusExplorer/test/defined.fixture.ts';

const parsed = parseSubject('pathogen:dengue', CATALOG);
const dengue = defined(isPathogenNode(parsed) ? parsed : undefined, 'dengue in the catalog');

describe('the pathogen picker', () => {
    const values = (kind: Parameters<typeof subjectOptions>[0]) => subjectOptions(kind).map((option) => option.value);

    it('of a virus report offers a group and a family above the pathogens they hold, indented', () => {
        const options = subjectOptions('virus');
        const ebola = defined(
            options.find((option) => option.value === 'family:ebola'),
            'the Ebola family among the options',
        );
        const zaire = defined(
            options.find((option) => option.value === 'pathogen:ebola_zaire'),
            'Ebola Zaire among the options',
        );
        expect(ebola.group).toBe(zaire.group);
        expect(zaire.depth).toBe((ebola.depth ?? 0) + 1);
        expect(options.some((option) => option.value.startsWith('group:'))).toBe(true);
    });

    it('of a virus report offers the subtypes that stand as pathogens under the pathogen they are of', () => {
        const options = subjectOptions('virus');
        const pathogen = defined(
            options.find((option) => option.value === 'pathogen:dengue'),
            'dengue among the options',
        );
        const serotype = defined(
            options.find((option) => option.value === 'pathogen:dengue/serotype=DENV-2'),
            'DENV-2 among the options',
        );
        expect(serotype.label).toBe('DENV-2');
        expect(serotype.group).toBe(pathogen.group);
        expect(serotype.depth).toBe((pathogen.depth ?? 0) + 1);
        expect(options.some((option) => option.value.includes('lineage='))).toBe(false);
    });

    it('of a lineage report offers the pathogens with a classification alone', () => {
        expect(values('lineage').every((value) => value.startsWith('pathogen:') && !value.includes('/'))).toBe(true);
        expect(values('lineage')).toContain('pathogen:ebola_zaire');
        expect(values('lineage')).not.toContain('pathogen:ebola_sudan');
        expect(values('lineage')).not.toContain('pathogen:andv');
    });

    it('of a mutation report offers the subjects with one reference genome each', () => {
        expect(values('mutations')).toContain('pathogen:andv');
        expect(values('mutations')).toContain('pathogen:dengue/serotype=DENV-2');
        expect(values('mutations')).not.toContain('pathogen:dengue');
        expect(values('mutations').some((value) => value.startsWith('group:') || value.startsWith('family:'))).toBe(
            false,
        );
    });
});

describe('subjectValue', () => {
    it('shows a subtype as its pathogen where the picker offers no subtypes', () => {
        expect(subjectValue(withLevel(dengue, 'serotype', 'DENV-1'), 'lineage')).toBe('pathogen:dengue');
    });

    it('shows a subtype offered as a pathogen as itself, and a lineage of it as the pathogen it lies in', () => {
        const serotype = withLevel(dengue, 'serotype', 'DENV-2');
        expect(subjectValue(serotype, 'virus')).toBe('pathogen:dengue/serotype=DENV-2');
        expect(subjectValue(serotype, 'mutations')).toBe('pathogen:dengue/serotype=DENV-2');
        expect(subjectValue(withLevel(serotype, 'lineage', '2II'), 'virus')).toBe('pathogen:dengue');
    });
});
