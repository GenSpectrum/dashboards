/**
 * Keep each field on one line, preserve empty columns for missing values, and mark text that a spreadsheet would
 * evaluate as a formula as text.
 */
export function formatTsvRow(cells: readonly (string | number | null)[]): string {
    return cells.map((cell) => (typeof cell === 'string' ? textCell(cell) : cell)).join('\t');
}

function textCell(text: string): string {
    const line = text.replace(/[\t\r\n]+/g, ' ');
    return /^\s*[=+\-@]/.test(line) ? `'${line}` : line;
}
