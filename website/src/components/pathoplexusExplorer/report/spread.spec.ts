import { expect, test } from 'vitest';

import { plural, spreadFigure, spreadPhrase } from './spread.ts';
import { WORLD } from '../../../pathoplexusExplorer/domain/geography.ts';

const USA = { level: 'country', country: 'USA' } as const;
const ILLINOIS = { level: 'admin1', country: 'USA', admin1: 'Illinois' } as const;
const SINGAPORE = { level: 'country', country: 'Singapore' } as const;
const AFRICA = { level: 'continent', continent: 'Africa' } as const;

const rows = [
    { geoLocCountry: 'USA', geoLocAdmin1: 'Illinois', n: 3 },
    { geoLocCountry: 'USA', geoLocAdmin1: 'Ohio', n: 1 },
    { geoLocCountry: 'USA', geoLocAdmin1: null, n: 2 },
];

test('a level label is made plural word by word', () => {
    expect(plural('lineage')).toBe('lineages');
    expect(plural('genotype')).toBe('genotypes');
    expect(plural('province or state')).toBe('provinces or states');
    expect(plural('country')).toBe('countries');
    expect(plural('clades')).toBe('clades');
});

test('the spread of a report counts the areas one level below its place', () => {
    expect(spreadFigure(WORLD, undefined, 12)).toEqual({ label: 'Countries', value: '12' });
    expect(spreadFigure(WORLD, undefined, undefined).value).toBe('…');
    expect(spreadFigure(USA, rows, undefined)).toEqual({ label: 'Admin level 1', value: '2' });
    expect(spreadFigure(USA, undefined, undefined).value).toBe('…');
    expect(spreadFigure(SINGAPORE, [], undefined).value).toBe('—');
    expect(spreadFigure(ILLINOIS, rows, undefined)).toEqual({ label: 'Country', value: 'USA' });
});

test('the spread of a report is phrased by its place', () => {
    expect(spreadPhrase(WORLD, undefined, 1)).toBe('from 1 country');
    expect(spreadPhrase(AFRICA, undefined, 3)).toBe('from 3 countries of Africa');
    expect(spreadPhrase(USA, rows, 1)).toBe('from 2 provinces or states of USA');
    expect(spreadPhrase(USA, [], 1)).toBe('from USA');
    expect(spreadPhrase(SINGAPORE, [], 1)).toBe('from Singapore');
    expect(spreadPhrase(ILLINOIS, rows, 1)).toBe('from Illinois');
});
