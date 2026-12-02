/** The IUPAC nucleotide ambiguity codes, each with the bases that it stands for. */
/* eslint-disable @typescript-eslint/naming-convention -- the keys are symbols */
export const NUCLEOTIDE_CODES: Readonly<Record<string, string>> = {
    N: 'ACGT',
    R: 'AG',
    Y: 'CT',
    S: 'CG',
    W: 'AT',
    K: 'GT',
    M: 'AC',
    B: 'CGT',
    D: 'AGT',
    H: 'ACT',
    V: 'ACG',
};

export const AMBIGUOUS_AMINO_ACIDS: readonly string[] = ['X'];
