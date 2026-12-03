import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { PeriodControl } from './PeriodControl.tsx';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';

/** Focusing the field puts the cursor into its first segment, the month in an en-US browser. */
function focus(screen: Awaited<ReturnType<typeof render>>, label: string) {
    (screen.getByLabelText(label).element() as HTMLInputElement).focus();
}

async function opened(period: Period, onChange: (period: Period) => void) {
    const screen = await render(<PeriodControl period={period} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: /Collection dates/ }));
    return screen;
}

const Stateful = ({ onChange }: { onChange: (period: Period) => void }) => {
    const [period, setPeriod] = useState<Period>({});
    return (
        <PeriodControl
            period={period}
            onChange={(next) => {
                setPeriod(next);
                onChange(next);
            }}
        />
    );
};

describe('a date field', () => {
    test('applies a typed start when the end field is clicked, and then the typed end', async () => {
        const onChange = vi.fn();
        const screen = await render(<Stateful onChange={onChange} />);
        await userEvent.click(screen.getByRole('button', { name: /Collection dates/ }));

        focus(screen, 'Collected from');
        await userEvent.keyboard('01012018');
        await userEvent.click(screen.getByLabelText('Collected to'), { position: { x: 12, y: 8 } });
        await userEvent.keyboard('12312019{Enter}');

        expect(onChange).toHaveBeenLastCalledWith({ from: '2018-01-01', to: '2019-12-31' });
    });

    test('applies a typed date once, on Enter', async () => {
        const onChange = vi.fn();
        const screen = await opened({}, onChange);

        focus(screen, 'Collected from');
        await userEvent.keyboard('03152024');
        expect(onChange).not.toHaveBeenCalled();
        await userEvent.keyboard('{Enter}');

        expect(onChange).toHaveBeenCalledExactlyOnceWith({ from: '2024-03-15' });
    });

    test('applies a typed date to the period as it is when the date is committed', async () => {
        const onChange = vi.fn();
        const screen = await opened({ from: '2024-03-15' }, onChange);

        focus(screen, 'Collected to');
        await userEvent.keyboard('01012025');
        await screen.rerender(<PeriodControl period={{ from: '2024-06-01' }} onChange={onChange} />);
        await userEvent.keyboard('{Enter}');

        expect(onChange).toHaveBeenCalledExactlyOnceWith({ from: '2024-06-01', to: '2025-01-01' });
    });

    test('discards a typed date when its own end changes from elsewhere', async () => {
        const onChange = vi.fn();
        const screen = await opened({ from: '2024-03-15', to: '2024-12-31' }, onChange);

        focus(screen, 'Collected to');
        await userEvent.keyboard('01012025');
        await screen.rerender(<PeriodControl period={{}} onChange={onChange} />);
        await userEvent.keyboard('{Enter}');

        expect(onChange).not.toHaveBeenCalled();
        await expect.element(screen.getByLabelText('Collected to')).toHaveValue('');
    });

    test('closes and discards a typed date on going back or forward in the history', async () => {
        const onChange = vi.fn();
        const screen = await opened({ from: '2024-03-15', to: '2024-12-31' }, onChange);

        window.history.pushState(null, '', window.location.href);
        focus(screen, 'Collected to');
        await userEvent.keyboard('01012025');
        window.history.back();
        await expect.element(screen.getByLabelText('Collected to')).not.toBeInTheDocument();
        await expect.element(screen.getByRole('button', { name: /Collection dates/ })).toHaveFocus();
        await userEvent.click(screen.getByRole('button', { name: /Collection dates/ }));

        expect(onChange).not.toHaveBeenCalled();
        await expect.element(screen.getByLabelText('Collected to')).toHaveValue('2024-12-31');
    });

    test("keeps a typed date and its popover when the mouse's back or forward button is pressed", async () => {
        const onChange = vi.fn();
        const screen = await opened({ from: '2024-03-15', to: '2024-12-31' }, onChange);

        focus(screen, 'Collected to');
        await userEvent.keyboard('01012025');
        const press = new MouseEvent('mousedown', { button: 3, bubbles: true, cancelable: true });
        document.body.dispatchEvent(press);

        expect(press.defaultPrevented).toBe(true);
        await expect.element(screen.getByLabelText('Collected to')).toHaveFocus();
        expect(onChange).not.toHaveBeenCalled();
    });

    test('does not apply an incomplete date, and Escape discards a typed one', async () => {
        const onChange = vi.fn();
        const screen = await opened({ from: '2020-01-01' }, onChange);

        focus(screen, 'Collected from');
        await userEvent.keyboard('{Backspace}{Enter}');
        await userEvent.keyboard('03152024{Escape}');

        expect(onChange).not.toHaveBeenCalled();
    });

    test('removes an end of the period whose field is cleared with the keyboard', async () => {
        const onChange = vi.fn();
        const screen = await opened({ from: '2020-03-15', to: '2024-03-15' }, onChange);

        focus(screen, 'Collected to');
        await userEvent.keyboard('{Backspace}{Tab}{Backspace}{Tab}{Backspace}{Enter}');

        expect(onChange).toHaveBeenLastCalledWith({ from: '2020-03-15', to: undefined });
    });

    test.each([0, 150])(
        'applies only a preset chosen after a date was typed, with the button held for %i ms',
        async (delay) => {
            const onChange = vi.fn();
            const screen = await opened({ from: '2020-03-15', to: '2024-03-15' }, onChange);

            focus(screen, 'Collected to');
            await userEvent.keyboard('12312023');
            await userEvent.click(screen.getByRole('button', { name: 'All dates' }), { delay });
            await new Promise((resolve) => setTimeout(resolve, 50));

            expect(onChange).toHaveBeenCalledTimes(1);
            expect(onChange).toHaveBeenCalledWith({});
        },
    );

    test('does not apply a start after today', async () => {
        const onChange = vi.fn();
        const screen = await opened({ to: '2999-12-31' }, onChange);

        focus(screen, 'Collected from');
        await userEvent.keyboard('01012999{Enter}');

        expect(onChange).not.toHaveBeenCalled();
    });
});
