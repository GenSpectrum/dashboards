/** RhyDB supplies the hierarchical columns and their lineage definitions. */

import { z } from 'astro/zod';

import { lineageTreeOf, type Hierarchy, type LineageDefinition, type LineageTree } from '../../domain/lineages.ts';
import { field, str, type Expr } from '../transport/expression.ts';
import { table, type Relation } from '../transport/relation.ts';
import { readText, type RhydbRow } from '../transport/row.ts';

export const DEFINITION_COLUMN = 'column_name';
export const DEFINITION_JSON = 'definition';

const lineageDefinitionSchema = z.record(
    z.string(),
    z.object({ parents: z.array(z.string()).optional(), aliases: z.array(z.string()).optional() }),
);

/** Lineage relation names include both the table and the column. */
export function definitionNameOf(tableName: string, column: string): string {
    return `${tableName}_${column}`;
}

export function definitionRelationsOf(tableName: string, column: string): { definitions: Expr; aliases: Expr } {
    const name = definitionNameOf(tableName, column);
    return { definitions: field(name), aliases: field(`${name}_aliases`) };
}

export function lineageDefinitionsQuery(columns: readonly { table: string; column: string }[]): Relation | undefined {
    const names = [...new Set(columns.map((need) => definitionNameOf(need.table, need.column)))];
    if (names.length === 0) {
        return undefined;
    }
    return table('lineage_definitions')
        .filter(field(DEFINITION_COLUMN).isIn(names.map(str)))
        .project([DEFINITION_COLUMN, DEFINITION_JSON]);
}

/** Columns without a returned definition have no hierarchy. */
export function hierarchyOf(rows: readonly RhydbRow[]): Hierarchy {
    const trees = new Map<string, LineageTree>();
    for (const row of rows) {
        const name = readText(row, DEFINITION_COLUMN);
        const written = row[DEFINITION_JSON];
        if (typeof written !== 'string') {
            throw new Error(`The lineage definition of ${name} is not written as text.`);
        }
        let definition: LineageDefinition;
        try {
            definition = lineageDefinitionSchema.parse(JSON.parse(written));
        } catch {
            throw new Error(`The lineage definition of ${name} could not be read.`);
        }
        trees.set(name, lineageTreeOf(definition));
    }
    return (table, column) => trees.get(definitionNameOf(table, column));
}
