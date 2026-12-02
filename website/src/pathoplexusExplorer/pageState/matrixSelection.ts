import { LEVEL_PREFIX, NOTHING, type Dimension, type ValuesLookup } from '../dataLayer/filters/dimensions.ts';
import { acceptedValues, matrixScope, type Constraint, type Constraints } from '../dataLayer/filters/selection.ts';
import { canQuote } from '../dataLayer/transport/escape.ts';
import { decodedValue } from '../domain/text.ts';

const NOTHING_TOKEN = '(none)';

export function parseConstraints(text: string | null): Constraints | undefined {
    const dimensions: Record<string, Constraint> = Object.create(null);
    if (text === null || text === '') {
        return dimensions;
    }
    for (const part of text.split(';')) {
        const equals = part.indexOf('=');
        const id = decodedValue(part.slice(0, equals));
        const body = part.slice(equals + 1);
        const exclude = body.startsWith('!');
        if (equals <= 0 || Object.hasOwn(dimensions, id)) {
            return undefined;
        }
        const values: string[] = [];
        for (const token of (exclude ? body.slice(1) : body).split(',')) {
            const value = decodedValue(token);
            const chosen = token === NOTHING_TOKEN ? NOTHING : value;
            if (value === '' || !canQuote(value) || values.includes(chosen)) {
                return undefined;
            }
            values.push(chosen);
        }
        dimensions[id] = exclude ? { values, exclude } : { values };
    }
    return dimensions;
}

function encodeFilterValue(value: string): string {
    if (value === NOTHING) {
        return NOTHING_TOKEN;
    }
    if (value === NOTHING_TOKEN) {
        return '%28none%29';
    }
    return encodeURIComponent(value).replace(/^!/, '%21');
}

export function formatConstraints(dimensions: Constraints): string {
    return Object.entries(dimensions)
        .filter((entry): entry is [string, Constraint] => (entry[1]?.values.length ?? 0) > 0)
        .map(([id, constraint]) => {
            const values = constraint.values.map(encodeFilterValue).join(',');
            return `${encodeURIComponent(id)}=${constraint.exclude === true ? '!' : ''}${values}`;
        })
        .join(';');
}

export function withValueToggled(dimensions: Constraints, id: string, value: string): Constraints {
    const current = dimensions[id] ?? { values: [] };
    const values = current.values.includes(value)
        ? current.values.filter((candidate) => candidate !== value)
        : [...current.values, value];
    return values.length === 0 ? withDimensionCleared(dimensions, id) : { ...dimensions, [id]: { ...current, values } };
}

export function withDimensionCleared(dimensions: Constraints, id: string): Constraints {
    const { [id]: _dropped, ...rest } = dimensions;
    return rest;
}

export function withDimensionInverted(dimensions: Constraints, id: string): Constraints {
    const current = dimensions[id];
    if (current === undefined) {
        return dimensions;
    }
    return { ...dimensions, [id]: { ...current, exclude: current.exclude !== true } };
}

export function constrainedCount(dimensions: Constraints): number {
    return Object.values(dimensions).filter((constraint) => (constraint?.values.length ?? 0) > 0).length;
}

/**
 * Remove constraints on dimensions that are not offered, and values that their dimension cannot filter by; undefined
 * when nothing is removed.
 */
export function withoutStrandedChoices(
    dimensions: Constraints,
    offered: readonly Dimension[],
): Constraints | undefined {
    const byId = new Map(offered.map((dimension) => [dimension.id, dimension] as const));
    let changed = false;
    const kept: Record<string, Constraint> = {};
    for (const [id, constraint] of Object.entries(dimensions)) {
        if (constraint === undefined || constraint.values.length === 0) {
            continue;
        }
        const dimension = byId.get(id);
        const values = dimension === undefined ? [] : acceptedValues(dimension, constraint.values);
        if (values.length !== constraint.values.length) {
            changed = true;
        }
        if (values.length > 0) {
            kept[id] = { ...constraint, values };
        }
    }
    return changed ? kept : undefined;
}

/** Whether the selection names a value that the data does not record, which no control of the matrix offers. */
export function hasUnrecordedChoice(
    dimensions: Constraints,
    offered: readonly Dimension[],
    lookup: ValuesLookup,
): boolean {
    return Object.entries(dimensions).some(([id, constraint]) => {
        const dimension = offered.find((candidate) => candidate.id === id);
        return (constraint?.values ?? []).some((value) => dimension?.isKnown?.(value, lookup) === false);
    });
}

/**
 * The choices after a change of the selection. A subtype choice belongs to one pathogen, so subtype choices are
 * dropped when the pathogen in scope changes, and so are the values that the new scope does not offer.
 */
export function withChoicesKept(previous: Constraints, next: Constraints): Constraints {
    const samePathogen = matrixScope(next).pathogen?.table === matrixScope(previous).pathogen?.table;
    const kept = samePathogen
        ? next
        : Object.fromEntries(Object.entries(next).filter(([id]) => !id.startsWith(LEVEL_PREFIX)));
    return withoutStrandedChoices(kept, matrixScope(kept).dimensions) ?? kept;
}
