import { compileVariant, lineageFilter } from './variantFilter.ts';
import { reportPeriod } from '../../domain/dates.ts';
import {
    admin1AreaOf,
    placesOfContinent,
    placesOfSubregion,
    countryNamesOf,
    recordedPlaceOf,
    type Place,
} from '../../domain/geography.ts';
import type { Hierarchy } from '../../domain/lineages.ts';
import { hasVariant, type Period, type Scope } from '../../domain/scope.ts';
import { stepsOf, pathogenOf, type SubtypeStep, type Subject } from '../../domain/subject.ts';
import { UNEXPECTED_ERROR } from '../../domain/text.ts';
import { parseVariant, resolveVariant, type ReferenceSequences, type ResolvedTerm } from '../../domain/variant.ts';
import type { TableFilter } from '../queries/builders.ts';
import { COLUMNS } from '../queries/columns.ts';
import { and, dateLiteral, field, not, str, type Expr } from '../transport/expression.ts';
import { isNotNull } from '../transport/functions.ts';

export type ScopeLookups = {
    hierarchy: Hierarchy;
    admin1Names?: readonly (string | null)[];
    references?: ReferenceSequences;
};

export function scopeFilter(scope: Scope, lookups: ScopeLookups): TableFilter {
    const where = placeFilter(scope.where, lookups.admin1Names);
    const when = dateFilter(reportPeriod(scope.period));
    const variant = variantFilter(scope, lookups);
    return (table) =>
        and(
            subtypeFilter(scope.what, table, lookups),
            exceptFilter(scope.except, table, lookups),
            variant?.(table),
            where,
            when,
        );
}

function exceptFilter(except: Subject | undefined, table: string, lookups: ScopeLookups): Expr | undefined {
    const inside = except === undefined ? undefined : subtypeFilter(except, table, lookups);
    return inside === undefined ? undefined : not(inside);
}

function resolvedVariantOf(scope: Scope, lookups: ScopeLookups): ResolvedTerm[] | undefined {
    if (!hasVariant(scope)) {
        return undefined;
    }
    // A report counts nothing for a query until it is known to resolve.
    const references = lookups.references;
    const parsed = parseVariant(scope.variant);
    const resolved = parsed.ok && references !== undefined ? resolveVariant(parsed.terms, references) : undefined;
    if (resolved?.ok !== true) {
        throw new Error(UNEXPECTED_ERROR);
    }
    return resolved.terms;
}

function variantFilter(scope: Scope, lookups: ScopeLookups): TableFilter | undefined {
    const terms = resolvedVariantOf(scope, lookups);
    const pathogen = pathogenOf(scope.what);
    if (terms === undefined || pathogen === undefined) {
        return undefined;
    }
    const table = pathogen.table;
    const expr = compileVariant(terms);
    return (candidate) => (candidate === table ? expr : undefined);
}

function subtypeFilter(what: Subject, table: string, lookups: ScopeLookups): Expr | undefined {
    if (what.kind !== 'subtype' || what.pathogen.table !== table) {
        return undefined;
    }
    return and(...stepsOf(what).map((step) => stepFilter(what, step, lookups)));
}

/** Include descendants when the subtype column has a lineage definition. */
function stepFilter(what: Subject & { kind: 'subtype' }, step: SubtypeStep, lookups: ScopeLookups): Expr {
    return and(
        isNotNull(field(step.column)),
        lineageFilter({
            table: what.pathogen.table,
            column: step.column,
            value: step.value,
            hierarchy: lookups.hierarchy,
        }),
    );
}

/** Expand mapped divisions to the recorded spellings that resolve to them. */
function placeFilter(place: Place, admin1Names?: readonly (string | null)[]): Expr | undefined {
    const country = field(COLUMNS.country);
    switch (place.level) {
        case 'world':
            return undefined;
        case 'continent':
            return country.isIn([...new Set(placesOfContinent(place.continent).flatMap(countryNamesOf))].map(str));
        case 'subregion':
            return country.isIn([...new Set(placesOfSubregion(place.subregion).flatMap(countryNamesOf))].map(str));
        case 'country':
            return countryFilter(place.country);
        case 'admin1': {
            // The recorded spellings that the province tables count under this division.
            const recorded = (admin1Names ?? []).filter((value): value is string => {
                const name = recordedPlaceOf(value);
                return name !== null && admin1AreaOf(place.country, name) === place.admin1;
            });
            const spellings = [...new Set([place.admin1, ...recorded])];
            const admin1 =
                spellings.length === 1
                    ? field(COLUMNS.admin1).eq(str(place.admin1))
                    : field(COLUMNS.admin1).isIn(spellings.map(str));
            return and(countryFilter(place.country), admin1);
        }
    }
}

function countryFilter(name: string): Expr {
    const names = countryNamesOf(name);
    const country = field(COLUMNS.country);
    return names.length === 1 ? country.eq(str(names[0])) : country.isIn(names.map(str));
}

/** Require the complete date range to fit. An undated entry can carry its release date as the upper bound. */
export function dateFilter({ from, to }: Period): Expr | undefined {
    return and(
        from === undefined ? undefined : field(COLUMNS.lower).gte(dateLiteral(from)),
        to === undefined || from !== undefined ? undefined : isNotNull(field(COLUMNS.lower)),
        to === undefined ? undefined : field(COLUMNS.upper).lte(dateLiteral(to)),
    );
}

export function lookupsNeeded(scope: Scope): { admin1Country: string | undefined; references: boolean } {
    return {
        admin1Country: scope.where.level === 'admin1' ? scope.where.country : undefined,
        references: hasVariant(scope),
    };
}
