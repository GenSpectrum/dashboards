import { useMemo, useRef, useState, type FC } from 'react';

import { chosenBars, KEYED_UPDATE, keyedPeriod, keyedUpdate, type KeySeries } from './timelineKeys.ts';
import { bucketAxisOf, countsPerBucket } from '../../../pathoplexusExplorer/dataLayer/analyses/timeSeries.ts';
import type { RhydbRow } from '../../../pathoplexusExplorer/dataLayer/transport/row.ts';
import { bucketLabel, bucketRange } from '../../../pathoplexusExplorer/domain/dates.ts';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';
import { formatCount } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { SEQUENTIAL } from '../ui/colors.ts';
import { usePopState } from '../ui/usePopState.ts';

const HEIGHT = 72;

type TimelineProps = {
    rows: readonly RhydbRow[];
    period: Period;
    isLoading: boolean;
    /** `replace` is set for a key that follows another key, so that a series of keys adds one history entry. */
    onPeriod: (period: Period, replace?: boolean) => void;
};

export const Timeline: FC<TimelineProps> = ({ rows, period, isLoading, onPeriod }) => {
    const bars = useRef<HTMLDivElement>(null);
    /** The bucket where a drag started and the one under the pointer, which keep their bars when new counts arrive. */
    const [drag, setDrag] = useState<{ anchor: string; head: string } | undefined>(undefined);
    /** The series of keys in progress, until the pointer or the focus moves away. */
    const keyed = useRef<KeySeries | undefined>(undefined);
    /** Whether a key went back in history; the timeline ignores keys until it has. */
    const goingBack = useRef(false);
    usePopState(() => {
        keyed.current = undefined;
        goingBack.current = false;
        setDrag(undefined);
    });

    const model = useMemo(() => {
        const axis = bucketAxisOf(rows);
        if (axis === undefined) {
            return undefined;
        }
        const counted = countsPerBucket(rows, axis.buckets, axis.granularity);
        return { ...axis, ...counted, largest: Math.max(1, ...counted.counts) };
    }, [rows]);

    if (model === undefined) {
        return (
            <p className='text-xs text-stone-500'>
                {isLoading ? 'Counting the collection dates…' : 'No sequence in the selection has a collection date.'}
            </p>
        );
    }

    const bucketAt = (clientX: number): number => {
        const box = bars.current?.getBoundingClientRect();
        if (box === undefined) {
            return 0;
        }
        const across = Math.min(0.999, Math.max(0, (clientX - box.left) / box.width));
        return Math.floor(across * model.buckets.length);
    };
    const choose = (anchor: number, head: number) => {
        const first = model.buckets[Math.min(anchor, head)];
        const last = model.buckets[Math.max(anchor, head)];
        onPeriod({ from: bucketRange(first).from, to: bucketRange(last).to });
    };
    // A drag whose buckets the new counts no longer have chooses nothing.
    const dragged =
        drag === undefined
            ? undefined
            : { anchor: model.buckets.indexOf(drag.anchor), head: model.buckets.indexOf(drag.head) };
    const dragging = dragged !== undefined && dragged.anchor >= 0 && dragged.head >= 0 ? dragged : undefined;
    const chosen = chosenBars(model.buckets, period, dragging);
    const notDrawn = model.undated + model.imprecise + model.offAxis;

    return (
        <figure className={`report-figure flex flex-col gap-1 ${isLoading ? 'opacity-50' : ''}`}>
            <figcaption className='report-label flex items-baseline justify-between font-semibold tracking-wider text-stone-500 uppercase'>
                <span>Collection date</span>
                <span className='font-normal normal-case'>Drag across the bars to choose a period</span>
            </figcaption>
            <div
                ref={bars}
                role='group'
                aria-label='Collection period'
                tabIndex={0}
                className='flex touch-none items-end gap-px select-none'
                style={{ height: HEIGHT }}
                onPointerDown={(event) => {
                    // Only the main button chooses a period.
                    if (event.button !== 0) {
                        return;
                    }
                    keyed.current = undefined;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    const bucket = model.buckets[bucketAt(event.clientX)];
                    setDrag({ anchor: bucket, head: bucket });
                }}
                onPointerMove={(event) => {
                    if (drag !== undefined) {
                        setDrag({ ...drag, head: model.buckets[bucketAt(event.clientX)] });
                    }
                }}
                onPointerUp={(event) => {
                    setDrag(undefined);
                    if (dragging !== undefined) {
                        choose(dragging.anchor, bucketAt(event.clientX));
                    }
                }}
                onPointerCancel={() => setDrag(undefined)}
                onBlur={() => {
                    keyed.current = undefined;
                }}
                // The timeline bars form the collection period control and support keyboard input.
                onKeyDown={(event) => {
                    // Keys with Alt, Ctrl or Meta belong to the browser, such as Alt+← for Back. A drag in progress ends
                    // before keys choose a period.
                    if (event.altKey || event.ctrlKey || event.metaKey || drag !== undefined) {
                        return;
                    }
                    const next = keyedPeriod(event.key, model.buckets, period, event.shiftKey);
                    if (next === undefined) {
                        return;
                    }
                    event.preventDefault();
                    if (goingBack.current) {
                        return;
                    }
                    const update = keyedUpdate(next, period, keyed.current);
                    if (update === KEYED_UPDATE.back) {
                        goingBack.current = true;
                        window.history.back();
                    } else if (update !== undefined) {
                        const replace = update === KEYED_UPDATE.replace;
                        onPeriod(next, replace);
                        keyed.current = { before: (replace ? keyed.current?.before : undefined) ?? period, last: next };
                    }
                }}
            >
                {model.buckets.map((bucket, index) => (
                    <div
                        key={bucket}
                        title={`${bucketLabel(bucket)}: ${formatCount(model.counts[index])} sequences`}
                        className='flex-1'
                        style={{
                            height: `${Math.max(model.counts[index] > 0 ? 2 : 0, (model.counts[index] / model.largest) * 100)}%`,
                            background: chosen[index] ? SEQUENTIAL[5] : '#d6d3cb',
                        }}
                    />
                ))}
            </div>
            <div className='report-note flex justify-between text-stone-500'>
                <span>{bucketLabel(model.buckets[0])}</span>
                <span>{bucketLabel(model.buckets.at(-1) ?? '')}</span>
            </div>
            <figcaption className='report-note min-h-4 text-stone-600'>
                {notDrawn > 0 &&
                    `${formatCount(notDrawn)} ${notDrawn === 1 ? 'sequence' : 'sequences'} could not be shown.`}
            </figcaption>
        </figure>
    );
};
