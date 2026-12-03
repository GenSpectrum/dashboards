import { bucketRange } from '../../../pathoplexusExplorer/domain/dates.ts';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';

/**
 * Which bars of the timeline are chosen: those between the ends of a drag in progress, otherwise those that overlap
 * the period. Without a period every bar is chosen.
 */
export function chosenBars(
    buckets: readonly string[],
    period: Period,
    drag: { anchor: number; head: number } | undefined,
): boolean[] {
    return buckets.map((bucket, index) => {
        if (drag !== undefined) {
            return index >= Math.min(drag.anchor, drag.head) && index <= Math.max(drag.anchor, drag.head);
        }
        const range = bucketRange(bucket);
        return (
            (period.from === undefined || range.to >= period.from) &&
            (period.to === undefined || range.from <= period.to)
        );
    });
}

/**
 * The period after a key on the timeline, or undefined for a key that the timeline leaves to the page. Arrow keys move
 * the end of the chosen bars by one, or their start with Shift, Home extends them to the first bar and End to the last,
 * and Escape clears the period. An end of the period that the key does not move stays where it was, and a key that
 * leaves the chosen bars as they are leaves the period as it is.
 */
export function keyedPeriod(
    key: string,
    buckets: readonly string[],
    period: Period,
    shift = false,
): Period | undefined {
    const chosen = chosenBars(buckets, period, undefined);
    const last = buckets.length - 1;
    const first = chosen.indexOf(true);
    const final = chosen.lastIndexOf(true);
    const start = first < 0 ? 0 : first;
    const end = final < 0 ? last : final;
    let next: { first: number; last: number };
    switch (key) {
        case 'Escape':
            return {};
        case 'ArrowRight':
        case 'ArrowLeft': {
            const step = key === 'ArrowRight' ? 1 : -1;
            const clamped = (index: number) => Math.max(0, Math.min(last, index));
            if (shift) {
                const head = clamped(start + step);
                next = { first: head, last: Math.max(final < 0 ? 0 : final, head) };
            } else {
                const head = clamped(end + step);
                next = { first: Math.min(first < 0 ? last : first, head), last: head };
            }
            break;
        }
        case 'Home':
            next = { first: 0, last: end };
            break;
        case 'End':
            next = { first: start, last };
            break;
        default:
            return undefined;
    }
    return {
        from: next.first === first ? period.from : bucketRange(buckets[next.first]).from,
        to: next.last === final ? period.to : bucketRange(buckets[next.last]).to,
    };
}

/** A series of keys on the timeline: the period before its first key, and the period that its last key chose. */
export type KeySeries = { before: Period; last: Period };

export const KEYED_UPDATE = { add: 'add', replace: 'replace', back: 'back' } as const;
export type KeyedUpdate = (typeof KEYED_UPDATE)[keyof typeof KEYED_UPDATE];

/**
 * How the period of a key is applied: not at all where it is the period already, by going back where it returns a
 * series of keys to the period before the series, in place of the current history entry where the period is still the
 * one that the series chose, so that a series of keys adds one entry, and as a new entry otherwise.
 */
export function keyedUpdate(next: Period, period: Period, series: KeySeries | undefined): KeyedUpdate | undefined {
    const same = (a: Period, b: Period) => a.from === b.from && a.to === b.to;
    if (same(next, period)) {
        return undefined;
    }
    if (series === undefined || !same(series.last, period)) {
        return KEYED_UPDATE.add;
    }
    return same(next, series.before) ? KEYED_UPDATE.back : KEYED_UPDATE.replace;
}
