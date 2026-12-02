/** The metadata sections of a report: hosts, submitters, and how precise the collection dates are. */

import { precisionOf, type DatePrecision } from '../../domain/dates.ts';
import { compareHostGroups, HOST_GROUP, hostGroupOf, type HostGroup } from '../../domain/hosts.ts';
import { compareNames } from '../../domain/text.ts';
import { COLUMNS } from '../queries/columns.ts';
import { readCount, readOptionalText, type RhydbRow } from '../transport/row.ts';

export type HostGroupCount = {
    group: HostGroup;
    n: number;
    /** The recorded host names in the group, the most frequent first. */
    names: { name: string; n: number }[];
};

/** Sequences per host group, the largest first and the unknown host last, from rows grouped by host name and taxon. */
export function hostGroupCounts(rows: readonly RhydbRow[]): HostGroupCount[] {
    const groups = new Map<HostGroup, { n: number; names: Map<string, number> }>();
    for (const row of rows) {
        const name = readOptionalText(row, COLUMNS.host);
        const group = hostGroupOf(name, readOptionalText(row, COLUMNS.hostTaxon));
        const entry = groups.get(group) ?? { n: 0, names: new Map<string, number>() };
        entry.n += readCount(row);
        if (name !== null) {
            entry.names.set(name, (entry.names.get(name) ?? 0) + readCount(row));
        }
        groups.set(group, entry);
    }
    return [...groups.entries()]
        .map(([group, { n, names }]) => ({
            group,
            n,
            names: [...names.entries()]
                .map(([name, count]) => ({ name, n: count }))
                .sort((a, b) => b.n - a.n || compareNames(a.name, b.name)),
        }))
        .sort(
            (a, b) =>
                Number(a.group === HOST_GROUP.unknown) - Number(b.group === HOST_GROUP.unknown) ||
                b.n - a.n ||
                compareHostGroups(a.group, b.group),
        );
}

/** A credited value: a submitting group, an author list or an affiliation. */
export type Credit = { label: string; n: number };

const UNKNOWN = 'Unknown';

/**
 * Sequences per submitting group, the largest first. Groups are told apart by ID, since registered groups can share a
 * name; a shared name is followed by the group's ID.
 */
export function submittingGroups(rows: readonly RhydbRow[]): Credit[] {
    const groups = new Map<string, { name: string | null; n: number }>();
    for (const row of rows) {
        const key = readOptionalText(row, COLUMNS.group) ?? '';
        const entry = groups.get(key) ?? { name: readOptionalText(row, COLUMNS.groupName), n: 0 };
        entry.n += readCount(row);
        groups.set(key, entry);
    }
    const groupsPerName = new Map<string, number>();
    for (const { name } of groups.values()) {
        if (name !== null) {
            groupsPerName.set(name, (groupsPerName.get(name) ?? 0) + 1);
        }
    }
    return [...groups.entries()]
        .filter(([, entry]) => entry.n > 0)
        .map(([id, { name, n }]) => ({
            label: name === null ? UNKNOWN : (groupsPerName.get(name) ?? 0) > 1 ? `${name} (group ${id})` : name,
            n,
        }))
        .sort(byCount);
}

/** Sequences per recorded value of a credit field, taken as a whole (a full author list counts as one value). */
export function credits(rows: readonly RhydbRow[], column: string): Credit[] {
    return rows
        .map((row) => ({ label: readOptionalText(row, column) ?? UNKNOWN, n: readCount(row) }))
        .filter((entry) => entry.n > 0)
        .sort(byCount);
}

function byCount(a: Credit, b: Credit): number {
    return b.n - a.n || compareNames(a.label, b.label);
}

/** Sequences per precision of the collection date, from rows grouped by collection date range. */
export function datePrecisionCounts(rows: readonly RhydbRow[]): Map<DatePrecision, number> {
    const counts = new Map<DatePrecision, number>();
    for (const row of rows) {
        const precision = precisionOf(readOptionalText(row, COLUMNS.lower), readOptionalText(row, COLUMNS.upper));
        counts.set(precision, (counts.get(precision) ?? 0) + readCount(row));
    }
    return counts;
}
