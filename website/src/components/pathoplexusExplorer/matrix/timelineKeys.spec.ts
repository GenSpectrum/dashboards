import { expect, test } from 'vitest';

import { chosenBars, KEYED_UPDATE, keyedPeriod, keyedUpdate } from './timelineKeys.ts';

const years = ['2020', '2021', '2022', '2023', '2024'];

test('the arrow keys move the end of the period by one bar and leave its start where it was', () => {
    const period = { from: '2021-03-15', to: '2022-06-10' };
    expect(keyedPeriod('ArrowRight', years, period)).toEqual({ from: '2021-03-15', to: '2023-12-31' });
    expect(keyedPeriod('ArrowLeft', years, period)).toEqual({ from: '2021-03-15', to: '2021-12-31' });
    expect(keyedPeriod('ArrowLeft', years, { from: '2021-03-15', to: '2021-06-10' })).toEqual({
        from: '2020-01-01',
        to: '2020-12-31',
    });
});

test('the arrow keys with Shift move the start of the period by one bar, and the end where the start passes it', () => {
    const period = { from: '2021-03-15', to: '2022-06-10' };
    expect(keyedPeriod('ArrowRight', years, period, true)).toEqual({ from: '2022-01-01', to: '2022-06-10' });
    expect(keyedPeriod('ArrowLeft', years, period, true)).toEqual({ from: '2020-01-01', to: '2022-06-10' });
    expect(keyedPeriod('ArrowRight', years, { from: '2022-03-15', to: '2022-06-10' }, true)).toEqual({
        from: '2023-01-01',
        to: '2023-12-31',
    });
    expect(keyedPeriod('ArrowRight', years, {}, true)).toEqual({ from: '2021-01-01' });
    expect(keyedPeriod('ArrowLeft', years, {}, true)).toEqual({});
});

test('Home and End extend the period to the first or the last bar', () => {
    const period = { from: '2022-03-15', to: '2023-06-10' };
    expect(keyedPeriod('Home', years, period)).toEqual({ from: '2020-01-01', to: '2023-06-10' });
    expect(keyedPeriod('End', years, period)).toEqual({ from: '2022-03-15', to: '2024-12-31' });
});

test('a key that leaves the chosen bars as they are leaves the period as it is', () => {
    expect(keyedPeriod('End', years, { from: '2022-04-01', to: '2024-10-01' })).toEqual({
        from: '2022-04-01',
        to: '2024-10-01',
    });
    expect(keyedPeriod('ArrowRight', years, {})).toEqual({});
    expect(keyedPeriod('Home', years, {})).toEqual({});
    expect(keyedPeriod('ArrowLeft', years, {})).toEqual({ to: '2023-12-31' });
});

test('Escape clears the period, and other keys are left to the page', () => {
    expect(keyedPeriod('Escape', years, { from: '2022-01-01' })).toEqual({});
    expect(keyedPeriod('a', years, { from: '2022-01-01' })).toBeUndefined();
});

test('the bars chosen are those that overlap the period, or between the ends of a drag in progress', () => {
    const months = ['2024-01', '2024-02', '2024-03'];
    expect(chosenBars(months, {}, undefined)).toEqual([true, true, true]);
    expect(chosenBars(months, { from: '2024-02-15' }, undefined)).toEqual([false, true, true]);
    expect(chosenBars(months, { to: '2024-01-31' }, undefined)).toEqual([true, false, false]);
    expect(chosenBars(months, { from: '2024-02-15' }, { anchor: 2, head: 0 })).toEqual([true, true, true]);
});

test('a series of keys adds one history entry, and a key that changes nothing adds none', () => {
    const first = { to: '2023-12-31' };
    const second = { to: '2022-12-31' };
    expect(keyedUpdate({}, {}, undefined)).toBeUndefined();
    expect(keyedUpdate(first, {}, undefined)).toBe(KEYED_UPDATE.add);
    expect(keyedUpdate(second, first, { before: {}, last: first })).toBe(KEYED_UPDATE.replace);
    // After Back to a period that no key chose, the next key adds an entry again.
    expect(keyedUpdate(first, {}, { before: {}, last: second })).toBe(KEYED_UPDATE.add);
});

test('a series of keys that returns to the period before it goes back to the entry before it', () => {
    const first = { to: '2023-12-31' };
    expect(keyedUpdate({}, first, { before: {}, last: first })).toBe(KEYED_UPDATE.back);
    expect(keyedUpdate({}, first, undefined)).toBe(KEYED_UPDATE.add);
});
