/** Keep this scope in sync with report panels so that accession downloads include all entries that a report uses. */

import type { Hierarchy } from './lineages.ts';
import { comparableParentOf } from './reference.ts';
import type { ReportRef } from './reports.ts';
import type { Scope } from './scope.ts';
import { ALL, menuSubjectOf, sameSubject, subjectAncestors, type Subject } from './subject.ts';

/**
 * The entries that a report uses: its subject, and the sequences that it is compared with, which include it. A lineage
 * report compares its lineage with the pathogen or subtype that shares its reference genome, and with the pathogen of
 * the report menu; a lineage without either lists only its own entries.
 */
export function entryScopeOf(reference: ReportRef, hierarchy: Hierarchy): Scope {
    const { where, period } = reference;
    switch (reference.kind) {
        case 'location':
            return { what: ALL, where, period };
        case 'virus':
        case 'mutations':
            return { what: reference.what, where, period };
        case 'lineage':
            return { what: widestAbove(reference.what, hierarchy) ?? reference.what, where, period };
    }
}

function widestAbove(what: Subject, hierarchy: Hierarchy): Subject | undefined {
    const above = [menuSubjectOf(what), comparableParentOf(what, hierarchy)].filter((node) => node !== undefined);
    return subjectAncestors(what, hierarchy).find((ancestor) => above.some((node) => sameSubject(node, ancestor)));
}
