import { type FC, type RefObject, useEffect, useRef } from 'react';

import { Popover } from './Picker.tsx';
import { usePopState } from './usePopState.ts';
import { formatDate, isIsoDate, latestStart } from '../../../pathoplexusExplorer/domain/dates.ts';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';

/** The preset periods, counted back from today. */
function quickPeriods(): { label: string; period: Period }[] {
    return [
        { label: 'All dates', period: {} },
        { label: 'Last year', period: { from: since(1) } },
        { label: 'Last 2 years', period: { from: since(2) } },
        { label: 'Last 5 years', period: { from: since(5) } },
        { label: 'Last 10 years', period: { from: since(10) } },
    ];
}

function since(years: number): string {
    const date = new Date();
    date.setUTCFullYear(date.getUTCFullYear() - years);
    return date.toISOString().slice(0, 10);
}

function periodSummary(period: Period): string | undefined {
    const quick = quickPeriods().find(
        (entry) => entry.period.from === period.from && entry.period.to === period.to && entry.label !== 'All dates',
    );
    if (quick !== undefined) {
        return quick.label;
    }
    if (period.from === undefined && period.to === undefined) {
        return undefined;
    }
    if (period.from !== undefined && period.to !== undefined) {
        return `${formatDate(period.from)} – ${formatDate(period.to)}`;
    }
    return period.from !== undefined ? `from ${formatDate(period.from)}` : `up to ${formatDate(period.to)}`;
}

type PeriodControlProps = { period: Period; onChange: (period: Period) => void };

export const PeriodControl: FC<PeriodControlProps> = ({ period, onChange }) => {
    const current = JSON.stringify(period);
    // A preset replaces the dates that the fields hold.
    const preset = useRef(false);
    return (
        <Popover label='Collection dates' value={periodSummary(period)} placeholder='All' width='w-64'>
            {(close) => (
                <div className='flex flex-col gap-2 p-2'>
                    <div className='flex flex-wrap gap-1'>
                        {quickPeriods().map((entry) => (
                            <button
                                key={entry.label}
                                type='button'
                                aria-pressed={JSON.stringify(entry.period) === current}
                                className={`border px-2 py-1 text-xs ${
                                    JSON.stringify(entry.period) === current
                                        ? 'border-stone-800 bg-stone-800 text-white'
                                        : 'border-stone-300 bg-white text-stone-700'
                                }`}
                                // Pressing a preset blurs a date field, which then leaves its typed date unapplied.
                                onMouseDown={() => {
                                    preset.current = true;
                                }}
                                onClick={() => {
                                    preset.current = true;
                                    onChange(entry.period);
                                    close();
                                }}
                            >
                                {entry.label}
                            </button>
                        ))}
                    </div>
                    <div className='flex items-center gap-1 text-xs'>
                        {/* Constrain each date using the other end of the range; a period starts by today. */}
                        <DateField
                            label='Collected from'
                            max={latestStart(period)}
                            value={period.from}
                            preset={preset}
                            onApply={(from) => onChange({ ...period, from })}
                        />
                        <span className='text-stone-500'>to</span>
                        <DateField
                            label='Collected to'
                            min={period.from}
                            value={period.to}
                            preset={preset}
                            onApply={(to) => onChange({ ...period, to })}
                        />
                    </div>
                </div>
            )}
        </Popover>
    );
};

type DateFieldProps = {
    label: string;
    value: string | undefined;
    min?: string;
    max?: string;
    /** Whether a preset was chosen since the popover opened, which replaces the dates that the fields hold. */
    preset: RefObject<boolean>;
    onApply: (date: string | undefined) => void;
};

/**
 * A date, typed or picked from the calendar, applies on Enter or when the field loses focus, so that the years which
 * typing passes through are not applied; Escape discards it.
 */
const DateField: FC<DateFieldProps> = ({ label, value, min, max, preset, onApply }) => {
    // The field keeps what is typed, since a browser can reset a date field whose value is set while it is edited; it
    // shows the period's date again when that changes, and when a date is discarded or cannot be applied.
    const field = useRef<HTMLInputElement>(null);
    const pending = useRef<string | undefined>(undefined);
    // A date applies to the period as it is when the date is committed.
    const latest = useRef<Target>({ min, max, onApply });
    const shown = useRef(value);
    useEffect(() => {
        latest.current = { min, max, onApply };
        shown.current = value;
    });
    const show = () => {
        if (field.current !== null) {
            field.current.value = shown.current ?? '';
        }
    };
    // A change from elsewhere, and going back or forward in the history, discard a date not yet applied.
    const discard = () => {
        pending.current = undefined;
        show();
    };
    useEffect(discard, [value]);
    usePopState(discard);
    useEffect(() => {
        preset.current = false;
    }, [preset]);
    // The browser gives an incomplete or invalid date as an empty value, which is not a cleared field.
    const read = (input: HTMLInputElement) => {
        pending.current = input.validity.badInput ? undefined : input.value;
    };
    const commit = () => {
        if (preset.current) {
            pending.current = undefined;
        } else if (!flush(pending, latest)) {
            show();
        }
    };
    return (
        <input
            ref={field}
            type='date'
            aria-label={label}
            min={min}
            max={max}
            className='min-w-0 flex-1 border border-stone-300 bg-white px-1.5 py-1'
            defaultValue={value ?? ''}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    commit();
                } else if (event.key === 'Escape') {
                    discard();
                }
            }}
            // Clearing the last part of a date changes no value, so the browser reports no change; read it after the key.
            onKeyUp={(event) => {
                if (event.key !== 'Enter' && event.key !== 'Escape') {
                    read(event.currentTarget);
                }
            }}
            onChange={(event) => read(event.target)}
            // Apply after the focus has moved, so that a click into the other field is not lost to the new render.
            onBlur={() => window.setTimeout(commit)}
        />
    );
};

type Target = { min?: string; max?: string; onApply: DateFieldProps['onApply'] };

/** Applies the typed date, if there is one; whether it was applied. */
function flush(pending: { current: string | undefined }, latest: { current: Target }): boolean {
    const typed = pending.current;
    pending.current = undefined;
    return typed !== undefined && applied(typed, latest.current);
}

/** Applies a cleared value or a valid date within the field's bounds, and nothing else; whether it applied it. */
function applied(value: string, { min, max, onApply }: Target): boolean {
    const within = (min === undefined || value >= min) && (max === undefined || value <= max);
    if (value === '' || (isIsoDate(value) && within)) {
        onApply(value === '' ? undefined : value);
        return true;
    }
    return false;
}
