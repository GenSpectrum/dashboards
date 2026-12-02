/** Report selections are stored as URL query parameters. */

import { namesPlaceholder } from '../dataLayer/analyses/menus.ts';
import { canQuote } from '../dataLayer/transport/escape.ts';
import { CATALOG } from '../domain/catalog.ts';
import { parsePeriodKey } from '../domain/dates.ts';
import { isAdmin1Of, parsePlace, placedCountryOf, placeKey, WORLD, type Place } from '../domain/geography.ts';
import { offeredLevels, referenceKeyOf } from '../domain/reference.ts';
import type { ReportKind, ReportRef } from '../domain/reports.ts';
import type { Period } from '../domain/scope.ts';
import {
    isPathogenNode,
    keepSteps,
    menuSubjectOf,
    parseSubject,
    stepsOf,
    subjectKey,
    type Subject,
} from '../domain/subject.ts';
import { parseVariant } from '../domain/variant.ts';

export type ChosenSubject = Exclude<Subject, { kind: 'all' }>;

export function isChosenSubject(node: Subject | undefined): node is ChosenSubject {
    return node !== undefined && node.kind !== 'all';
}

export type ReportParams = {
    where: Place;
    what?: ChosenSubject;
    query: string;
    period: Period;
};

/** Whether the report bar of this kind could have written the address. Values that only the data can confirm are checked by the page. */
export function isReportAddress(kind: ReportKind, params: URLSearchParams): boolean {
    const where = parsePlace(params.get('where'));
    const query = params.get('q') ?? '';
    if (
        ['where', 'what', 'when', 'q'].some(
            (key) => params.getAll(key).length > 1 || !canQuote(params.get(key) ?? ''),
        ) ||
        where === undefined ||
        placeKey(where) !== (params.get('where') ?? '') ||
        (where.level === 'admin1' && !isAdmin1Of(where.country, where.admin1)) ||
        ((where.level === 'country' || where.level === 'admin1') && placedCountryOf(where.country) === undefined) ||
        parsePeriodKey(params.get('when')) === undefined ||
        (kind !== 'mutations' && query !== '') ||
        query !== query.trim() ||
        (kind === 'mutations' && query !== '' && !parseVariant(query).ok)
    ) {
        return false;
    }
    const what = parseSubject(params.get('what'), CATALOG);
    if (
        what === undefined ||
        (what.kind === 'subtype' &&
            (what.steps.some((step) => !canQuote(step.value)) ||
                !inLevelOrder(what) ||
                namesPlaceholder(what.steps))) ||
        subjectKey(what) !== (params.get('what') ?? '')
    ) {
        return false;
    }
    if (what.kind === 'all') {
        // A mutation query needs the reference genome of a pathogen.
        return query === '';
    }
    const subject = subjectFor(kind, what);
    return subject !== undefined && subjectKey(subject) === subjectKey(what);
}

/** The report bar names each of a pathogen's levels at most once, in the catalog's order. */
function inLevelOrder(what: Subject & { kind: 'subtype' }): boolean {
    const order = what.pathogen.levels.map((level) => level.column);
    const positions = what.steps.map((step) => order.indexOf(step.column));
    return positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1]));
}

export function parseParams(params: URLSearchParams): ReportParams {
    const what = parseSubject(params.get('what'), CATALOG);
    return {
        where: parsePlace(params.get('where')) ?? WORLD,
        what: isChosenSubject(what) ? what : undefined,
        query: params.get('q') ?? '',
        period: parsePeriodKey(params.get('when')) ?? {},
    };
}

export function reportRefOf(kind: ReportKind, parsed: ReportParams): ReportRef | undefined {
    const period = parsed.period;
    if (kind === 'location') {
        return { kind, where: parsed.where, period };
    }
    const what = parsed.what;
    if (what === undefined) {
        return undefined;
    }
    if (kind === 'mutations') {
        return !isPathogenNode(what) || parsed.query === ''
            ? undefined
            : { kind, what, where: parsed.where, query: parsed.query, period };
    }
    if (kind === 'lineage' && what.kind !== 'subtype') {
        return undefined;
    }
    return { kind, what, where: parsed.where, period };
}

/** Retain only parameters used by the report being opened. */
export function forKind(kind: ReportKind, params: ReportParams): ReportParams {
    return {
        ...params,
        what: subjectFor(kind, params.what),
        query: kind === 'mutations' ? params.query : '',
    };
}

/**
 * The subject that a report of this kind is about: none for a location report, the menu's subject for a virus report,
 * a pathogen with a classification at the levels that its bar offers for a lineage report, and for a mutation report
 * only the subtype that selects the reference genome, since a mutation report does not narrow to lineages; none where
 * the reference genome is still to be chosen.
 */
export function subjectFor(kind: ReportKind, what: Subject | undefined): ChosenSubject | undefined {
    if (!isChosenSubject(what) || kind === 'location') {
        return undefined;
    }
    if (kind === 'virus') {
        return menuSubjectOf(what) as ChosenSubject;
    }
    if (!isPathogenNode(what)) {
        return undefined;
    }
    if (kind === 'lineage') {
        const offered = new Set(offeredLevels(what.pathogen, what).map((level) => level.column));
        return what.pathogen.levels.length > 0 && stepsOf(what).every((step) => offered.has(step.column))
            ? what
            : undefined;
    }
    if (referenceKeyOf(what.pathogen, what) === undefined) {
        return undefined;
    }
    if (what.kind !== 'subtype') {
        return what;
    }
    const column = what.pathogen.referenceColumn;
    return keepSteps(what, (step) => step.column === column) as ChosenSubject;
}
