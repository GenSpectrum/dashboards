import { useEffect, useRef } from 'react';

/** The mouse's back and forward buttons. */
export const HISTORY_BUTTONS: readonly number[] = [3, 4];

/**
 * Call `discard` when Back or Forward changes the address, to drop what was typed or keyed for the previous one, also
 * when they return to this page from another one and the browser restores it as it was. The mouse's back and forward
 * buttons keep the focus where it is, so that leaving a field does not apply its draft first.
 */
export function usePopState(discard: () => void): void {
    const latest = useRef(discard);
    latest.current = discard;
    useEffect(() => {
        const listener = () => latest.current();
        const restored = (event: PageTransitionEvent) => {
            if (event.persisted) {
                latest.current();
            }
        };
        const keepFocus = (event: MouseEvent) => {
            if (HISTORY_BUTTONS.includes(event.button)) {
                event.preventDefault();
            }
        };
        window.addEventListener('popstate', listener);
        window.addEventListener('pageshow', restored);
        window.addEventListener('mousedown', keepFocus, true);
        return () => {
            window.removeEventListener('popstate', listener);
            window.removeEventListener('pageshow', restored);
            window.removeEventListener('mousedown', keepFocus, true);
        };
    }, []);
}
