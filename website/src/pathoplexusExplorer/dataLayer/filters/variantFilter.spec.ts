import { expect, test } from 'vitest';

import { compileVariant, lineageFilter } from './variantFilter.ts';
import { parseVariant, resolveVariant } from '../../domain/variant.ts';
import { HIERARCHY } from '../../test/hierarchy.fixture.ts';

const sequences = {
    nucleotide: [{ name: 'main', display: '' }],
    aminoAcid: [{ name: 'F', display: 'F' }],
};
const compile = (text: string) => {
    const parsed = parseVariant(text);
    if (!parsed.ok) {
        throw new Error(`'${text}' could not be parsed`);
    }
    const resolved = resolveVariant(parsed.terms, sequences);
    if (!resolved.ok) {
        throw new Error(`'${text}' could not be resolved`);
    }
    return compileVariant(resolved.terms).render();
};

test('a named symbol, a bare position and a deletion compile to the predicates that test them', () => {
    expect(compile('F:K68N')).toBe("aminoAcidEquals(position := 68, symbol := 'N', sequenceName := 'F')");
    expect(compile('F:68')).toBe("hasAAMutation(position := 68, sequenceName := 'F')");
    expect(compile('C466T')).toBe("nucleotideEquals(position := 466, symbol := 'T', sequenceName := 'main')");
    expect(compile('466')).toBe("hasMutation(position := 466, sequenceName := 'main')");
    expect(compile('466-')).toBe("nucleotideEquals(position := 466, symbol := '-', sequenceName := 'main')");
});

test('several mutations compile to a predicate that a sequence with all of them meets', () => {
    expect(compile('F:K68N & C466T')).toBe(
        "aminoAcidEquals(position := 68, symbol := 'N', sequenceName := 'F') && " +
            "nucleotideEquals(position := 466, symbol := 'T', sequenceName := 'main')",
    );
});

test('an insertion compiles to a pattern in which ? stands for any symbols', () => {
    expect(compile('ins_F:214:E?PE')).toBe(
        "aminoAcidInsertionContains(position := 214, value := 'E.*PE', sequenceName := 'F')",
    );
    expect(compile('ins_F:214:E*')).toBe(
        "aminoAcidInsertionContains(position := 214, value := 'E\\*', sequenceName := 'F')",
    );
});

test('a lineage, with the lineages below it where the instance defines them', () => {
    const lineage = (value: string) =>
        lineageFilter({ table: 'rsv_a', column: 'lineage', value, hierarchy: HIERARCHY }).render();
    expect(lineage('A.D')).toBe(
        "lineage.lineageFromTables('A.D', rsv_a_lineage, rsv_a_lineage_aliases, includeSublineages := true)",
    );
    expect(lineage('A.9.9')).toBe("lineage = 'A.9.9'");
});
