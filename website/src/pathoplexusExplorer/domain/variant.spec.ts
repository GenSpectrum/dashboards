import { describe, expect, it } from 'vitest';

import {
    insertionsOf,
    mutationsOf,
    parseVariant,
    resolveVariant,
    type ReferenceSequences,
    type Term,
} from './variant.ts';

const RSV: ReferenceSequences = {
    nucleotide: [{ name: 'main', display: '' }],
    aminoAcid: ['NS1', 'F', 'G', 'M2-1'].map((name) => ({ name, display: name })),
};

const DENGUE_2: ReferenceSequences = {
    nucleotide: [{ name: 'DENV-2', display: '' }],
    aminoAcid: [
        { name: 'E-DENV-2', display: 'E' },
        { name: 'NS1-DENV-2', display: 'NS1' },
    ],
};

const CCHF: ReferenceSequences = {
    nucleotide: ['L', 'M', 'S'].map((name) => ({ name, display: name })),
    aminoAcid: ['RdRp', 'GPC', 'NP'].map((name) => ({ name, display: name })),
};

function parsed(text: string): Term[] {
    const result = parseVariant(text);
    if (!result.ok) {
        throw new Error(`'${text}' could not be parsed`);
    }
    return result.terms;
}

function resolved(text: string, sequences: ReferenceSequences) {
    const result = resolveVariant(parsed(text), sequences);
    if (!result.ok) {
        throw new Error(`'${text}' names a symbol that its sequence does not have`);
    }
    return result.terms;
}

describe('parseVariant', () => {
    it('parses nucleotide and amino-acid mutations', () => {
        expect(parsed('C466T')).toEqual([{ type: 'mutation', from: 'C', position: 466, to: 'T' }]);
        expect(parsed('f:k68n')).toMatchObject([{ prefix: 'f', from: 'K', position: 68, to: 'N' }]);
        expect(parsed('F:68')).toMatchObject([{ prefix: 'F', from: undefined, position: 68, to: undefined }]);
        expect(parsed('466-')).toMatchObject([{ position: 466, to: '-' }]);
        expect(parsed('466.')).toMatchObject([{ position: 466, to: '.' }]);
        expect(parsed('C466N')).toMatchObject([{ to: 'N' }]);
    });

    it('ignores spaces around a colon', () => {
        expect(parsed('F :K68N')).toMatchObject([{ prefix: 'F', from: 'K', position: 68, to: 'N' }]);
        expect(parsed('ins_F : 214 : E?PE')).toEqual([
            { type: 'insertion', prefix: 'F', position: 214, value: 'E?PE' },
        ]);
    });

    it('parses several mutations, all of which a sequence must have', () => {
        expect(parsed('C466T & F:K68N&ins_1:A')).toMatchObject([
            { type: 'mutation', position: 466 },
            { type: 'mutation', prefix: 'F' },
            { type: 'insertion', position: 1 },
        ]);
    });

    it('parses insertions, also before the first symbol', () => {
        expect(parsed('ins_F:214:E?PE')).toEqual([{ type: 'insertion', prefix: 'F', position: 214, value: 'E?PE' }]);
        expect(parsed('ins_22204:gag')).toEqual([
            { type: 'insertion', prefix: undefined, position: 22204, value: 'GAG' },
        ]);
        expect(parsed('ins_0:A')).toEqual([{ type: 'insertion', prefix: undefined, position: 0, value: 'A' }]);
    });

    it('refuses anything but a list of mutations', () => {
        for (const text of [
            '',
            'hello',
            'F:K68N &',
            'A1T, C2G',
            'A1T C2G',
            'A1T | C2G',
            '!C466T',
            '(C466T)',
            'lineage:A.D*',
            '[2-of: A1T, C2G]',
        ]) {
            expect(parseVariant(text), text).toEqual({ ok: false });
        }
    });

    it('refuses symbols that LAPIS does not accept', () => {
        for (const text of ['C466X', 'C466*', 'K466T', '0T', 'ins_100:A*', 'ins_100:A.G', 'ins_100:XYZ', 'ins_:1:A']) {
            expect(parseVariant(text), text).toEqual({ ok: false });
        }
    });

    it('refuses positions that a number cannot hold exactly', () => {
        for (const text of ['C9007199254740993T', 'F:100000000000000000000000', 'ins_9007199254740993:A']) {
            expect(parseVariant(text), text).toEqual({ ok: false });
        }
        expect(parsed('9007199254740991')).toMatchObject([{ position: 9007199254740991 }]);
    });
});

describe('resolveVariant', () => {
    it('tells genes from the single nucleotide sequence', () => {
        expect(resolved('C466T & f:K68N', RSV)).toEqual([
            { type: 'mutation', kind: 'nucleotide', sequence: 'main', display: '', position: 466, to: 'T' },
            { type: 'mutation', kind: 'aminoAcid', sequence: 'F', display: 'F', position: 68, to: 'N' },
        ]);
    });

    it('maps dengue genes to their serotype', () => {
        expect(resolved('E:N390S', DENGUE_2)).toMatchObject([
            { kind: 'aminoAcid', sequence: 'E-DENV-2', display: 'E' },
        ]);
    });

    it('needs a segment where there are several', () => {
        expect(resolved('S:C10T', CCHF)).toMatchObject([{ kind: 'nucleotide', sequence: 'S' }]);
        expect(resolveVariant(parsed('C10T'), CCHF)).toEqual({ ok: false });
    });

    it('takes a stop codon for an amino acid only', () => {
        expect(resolved('F:K68*', RSV)).toMatchObject([{ kind: 'aminoAcid', to: '*' }]);
        expect(resolveVariant(parsed('S:C10*'), CCHF)).toEqual({ ok: false });
        expect(resolveVariant(parsed('ins_S:10:E'), CCHF)).toEqual({ ok: false });
    });

    it('rejects unknown genes as unreadable, whatever the order of the terms', () => {
        expect(resolveVariant(parsed('Spike:N501Y'), RSV)).toEqual({ ok: false });
        expect(resolveVariant(parsed('lineage:A2'), RSV)).toEqual({ ok: false });
        expect(resolveVariant(parsed('Spike:N501Y & S:C10*'), CCHF)).toEqual({ ok: false });
        expect(resolveVariant(parsed('S:C10* & Spike:N501Y'), CCHF)).toEqual({ ok: false });
    });
});

describe('the terms that a report places on the genome', () => {
    it('keeps insertions apart from mutations', () => {
        const terms = resolved('ins_1234:ACG & C466T', RSV);
        expect(mutationsOf(terms).map((mutation) => mutation.position)).toEqual([466]);
        expect(insertionsOf(terms)).toEqual([
            { type: 'insertion', kind: 'nucleotide', sequence: 'main', display: '', position: 1234, value: 'ACG' },
        ]);
        expect(mutationsOf(resolved('ins_1234:ACG', RSV))).toEqual([]);
    });
});
