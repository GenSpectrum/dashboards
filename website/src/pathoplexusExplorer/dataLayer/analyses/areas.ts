/**
 * The areas that a report ranks: the countries of a world, continent or region report, or the provinces and states
 * of a country report. Rows are grouped by the place as recorded, so each row is first resolved to the area it means.
 */

import {
    admin1AreaOf,
    admin1PlaceOf,
    canonicalCountryOf,
    hasAdmin1Names,
    mapNameOf,
    placedCountryOf,
    recordedPlaceOf,
    type Place,
} from '../../domain/geography.ts';
import { compareNames } from '../../domain/text.ts';
import { DOT_LOCATIONS } from '../../mappingData/dotLocations.ts';
import { COLUMNS } from '../queries/columns.ts';
import type { ProportionRows } from '../queries/counts.ts';
import { readCount, type RhydbRow } from '../transport/row.ts';

/** One level of areas: how a report names them, and which area a grouped row belongs to. */
export type AreaLevel = {
    singular: string;
    plural: string;
    /** The area that a row's recorded place resolves to, or undefined when it resolves to none. */
    areaOf: (row: RhydbRow) => { name: string; place?: Place } | undefined;
};

/** The level of areas below a report's place. A province or state has no areas below it, so no row resolves. */
export function areaLevelBelow(where: Place): AreaLevel {
    if (where.level === 'admin1') {
        return { singular: 'province or state', plural: 'provinces or states', areaOf: () => undefined };
    }
    if (where.level === 'country') {
        return {
            singular: 'province or state',
            plural: 'provinces or states',
            areaOf: (row) => {
                const place = admin1PlaceOf(
                    where.country,
                    recordedPlaceOf(row[COLUMNS.country]),
                    recordedPlaceOf(row[COLUMNS.admin1]),
                );
                return place === undefined ? undefined : { name: place.admin1, place };
            },
        };
    }
    return {
        singular: 'country',
        plural: 'countries',
        areaOf: (row) => {
            const country = placedCountryOf(row[COLUMNS.country]);
            return country === undefined ? undefined : { name: country, place: { level: 'country', country } };
        },
    };
}

/**
 * The sequences of one area. `own` counts the sequences that the report is about, `all` those it compares them with,
 * such as the sequences with a mutation and all sequences with coverage at its position.
 */
export type AreaCount = { name: string; place?: Place; own: number; all: number };

/** Adds up the rows of each area and ranks the areas by `own`, then by `all`. Rows that resolve to no area drop out. */
export function rankAreas(
    level: AreaLevel,
    counted: readonly { row: RhydbRow; own: number; all: number }[],
): AreaCount[] {
    const totals = new Map<string, AreaCount>();
    for (const { row, own, all } of counted) {
        const area = level.areaOf(row);
        if (area === undefined) {
            continue;
        }
        const entry = totals.get(area.name) ?? { name: area.name, place: area.place, own: 0, all: 0 };
        entry.own += own;
        entry.all += all;
        totals.set(area.name, entry);
    }
    return [...totals.values()].sort((a, b) => b.own - a.own || b.all - a.all || compareNames(a.name, b.name));
}

/** Input for `rankAreas` when a report compares nothing: each row's count is both `own` and `all`. */
export function countsWithoutComparison(rows: readonly RhydbRow[]): { row: RhydbRow; own: number; all: number }[] {
    return rows.map((row) => ({ row, own: readCount(row), all: readCount(row) }));
}

export function hasPlacesBelow(where: Place): boolean {
    return where.level !== 'admin1';
}

/**
 * The number of provinces or states of a country that its sequences come from, counting only recorded names that
 * resolve to one on the map. Undefined for a country without a province map.
 */
export function admin1Count(country: string, rows: readonly RhydbRow[]): number | undefined {
    if (!hasAdmin1Names(country)) {
        return undefined;
    }
    const level = areaLevelBelow({ level: 'country', country });
    const found = new Set<string>();
    for (const row of rows) {
        const area = level.areaOf(row);
        if (readCount(row) > 0 && area !== undefined) {
            found.add(area.name);
        }
    }
    return found.size;
}

/** `rankAreas` for the rows of a proportion. Areas where `own` is zero are left out unless `includeZero` is set. */
export function rankComparedAreas(
    level: AreaLevel,
    rows: ProportionRows | undefined,
    includeZero: boolean,
): AreaCount[] | undefined {
    if (rows === undefined) {
        return undefined;
    }
    const n = (row: RhydbRow) => readCount(row);
    return rankAreas(level, [
        ...rows.own.map((row) => ({ row, own: n(row), all: 0 })),
        ...rows.all.map((row) => ({ row, own: 0, all: n(row) })),
    ]).filter((area) => includeZero || area.own > 0);
}

/**
 * What a map shows: sequences per area drawn on the map, the small places drawn as dots, and how many sequences it
 * cannot show, either without a recorded place or in an area that it does not draw. `drawn` holds the names of the
 * areas of the map. On the map of a country's provinces and states (`country`), rows of other countries are left out.
 */
export function mapFigures(
    rows: readonly RhydbRow[],
    country: string | undefined,
    drawn: ReadonlySet<string>,
): {
    counts: Map<string, number>;
    dots: { name: string; coordinates: readonly [number, number] }[];
    unshown: number;
    total: number;
} {
    const totals = new Map<string, number>();
    let unplaced = 0;
    for (const row of rows) {
        const n = readCount(row);
        const recorded = recordedPlaceOf(row[COLUMNS.country]);
        if (recorded === null) {
            unplaced += n;
            continue;
        }
        let key: string;
        if (country !== undefined) {
            const value = recordedPlaceOf(row[COLUMNS.admin1]);
            if (canonicalCountryOf(recorded) !== canonicalCountryOf(country)) {
                continue;
            }
            if (value === null) {
                unplaced += n;
                continue;
            }
            key = admin1AreaOf(country, value);
        } else {
            key = mapNameOf(recorded);
        }
        totals.set(key, (totals.get(key) ?? 0) + n);
    }
    const counts = new Map([...totals].filter(([, n]) => n > 0));
    const dots =
        country !== undefined
            ? []
            : Object.entries(DOT_LOCATIONS)
                  .filter(([name]) => counts.has(mapNameOf(name)) || counts.has(name))
                  .filter(([name]) => !drawn.has(mapNameOf(name)))
                  .map(([name, coordinates]) => ({ name: mapNameOf(name), coordinates }));
    const undrawn = [...totals.entries()]
        .filter(([key]) => !drawn.has(key) && !dots.some((dot) => dot.name === key))
        .reduce((sum, [, n]) => sum + n, 0);
    const total = [...totals.values()].reduce((sum, n) => sum + n, unplaced);
    return { counts, dots, unshown: unplaced + undrawn, total };
}
