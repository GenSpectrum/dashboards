import { expect, test } from 'vitest';

import {
    includesMutation,
    isValidTerm,
    looksNucleotide,
    parseQuery,
    termsOf,
    withoutTerm,
    withTerm,
    writtenTerm,
} from './terms.ts';

test('a term is added once and taken away by its place', () => {
    expect(withTerm('F:S190N', 'G:A74V')).toBe('F:S190N & G:A74V');
    expect(withTerm('F:S190N & G:A74V', 'F:S190N')).toBe('F:S190N & G:A74V');
    expect(withoutTerm('F:S190N & G:A74V', 0)).toBe('G:A74V');
    expect(withoutTerm('F:S190N', 0)).toBe('');
});

test('each mutation of a query is a term of its own', () => {
    expect(termsOf('A12C & G34T&C56G ')).toEqual(['A12C', 'G34T', 'C56G']);
    expect(termsOf('')).toEqual([]);
});

test('a valid term is one mutation', () => {
    expect(isValidTerm('F:K68N')).toBe(true);
    expect(isValidTerm('190')).toBe(true);
    expect(isValidTerm('A12C & G34T')).toBe(false);
    expect(isValidTerm('A12C | G34T')).toBe(false);
});

test('a term on a sequence that the genome lacks, or with a symbol that its sequence does not have, is not valid once the sequences are known', () => {
    const cchf = {
        nucleotide: ['L', 'M', 'S'].map((name) => ({ name, display: name })),
        aminoAcid: ['NP'].map((name) => ({ name, display: name })),
    };
    expect(isValidTerm('S:C10*')).toBe(true);
    expect(isValidTerm('S:C10*', cchf)).toBe(false);
    expect(isValidTerm('NP:K10*', cchf)).toBe(true);
    expect(isValidTerm('np : K10*', cchf)).toBe(true);
    expect(isValidTerm('Spike:N501Y')).toBe(true);
    expect(isValidTerm('Spike:N501Y', cchf)).toBe(false);
    expect(isValidTerm('C10T', cchf)).toBe(false);
});

test('a mutation is added once, however it is written', () => {
    const rsv = {
        nucleotide: [{ name: 'main', display: '' }],
        aminoAcid: ['F', 'G'].map((name) => ({ name, display: name })),
    };
    for (const term of ['F:K68N', 'f:k68n', 'F:68N']) {
        expect(withTerm('F:K68N', term, rsv), term).toBe('F:K68N');
    }
    expect(withTerm('F:K68N', 'F:K68', rsv)).toBe('F:K68N & F:K68');
    expect(withTerm('C10T', 'c10t', rsv)).toBe('C10T');
    expect(includesMutation('f:k68n & C10T', 'F:K68N', rsv)).toBe(true);
    expect(includesMutation('f:k68n', 'F:K68D', rsv)).toBe(false);
});

test('the box writes a term with the gene or segment as the genome names it and its symbols in capitals', () => {
    const cchf = {
        nucleotide: ['L', 'M', 'S'].map((name) => ({ name, display: name })),
        aminoAcid: [{ name: 'NP', display: 'NP' }],
    };
    expect(writtenTerm('np:k10n', cchf)).toBe('NP:K10N');
    expect(writtenTerm(' s : c10t ', cchf)).toBe('S:C10T');
    expect(writtenTerm('np:10', cchf)).toBe('NP:10');
    expect(writtenTerm('ins_s:214:acg', cchf)).toBe('ins_S:214:ACG');
    const single = { nucleotide: [{ name: 'main', display: '' }], aminoAcid: [] };
    expect(writtenTerm('c466-', single)).toBe('C466-');
    expect(writtenTerm('Spike:N501Y', cchf)).toBe('Spike:N501Y');
});

test('a position, with or without the base before it, is being typed as a nucleotide', () => {
    expect(looksNucleotide('466')).toBe(true);
    expect(looksNucleotide('C466')).toBe(true);
    expect(looksNucleotide(' t12 ')).toBe(true);
});

test('anything naming a gene is being typed as an amino acid', () => {
    expect(looksNucleotide('S:614')).toBe(false);
    expect(looksNucleotide('OPG197:E42')).toBe(false);
});

test('a gene name on its own, and nothing at all, are not nucleotides either', () => {
    expect(looksNucleotide('OPG')).toBe(false);
    expect(looksNucleotide('')).toBe(false);
    expect(looksNucleotide('   ')).toBe(false);
});

test('a query reads only where the mutation box could have written it', () => {
    const rsv = { nucleotide: [{ name: 'main', display: '' }], aminoAcid: [{ name: 'F', display: 'F' }] };
    expect(parseQuery('F:K68N & C466T', rsv)).toHaveLength(2);
    expect(parseQuery('f:k68n', rsv)).toBeUndefined();
    expect(parseQuery('Spike:N501Y', rsv)).toBeUndefined();
    expect(parseQuery('F:K68N | C466T', rsv)).toBeUndefined();
    expect(parseQuery('C466T & C466T', rsv)).toBeUndefined();
    expect(parseQuery('F:K68N&C466T', rsv)).toBeUndefined();
    expect(parseQuery(' F:K68N', rsv)).toBeUndefined();
    expect(parseQuery('C466T & A466T', rsv)).toBeUndefined();
});
