import { useEffect, useRef, type RefObject } from 'react';

import { HISTORY_BUTTONS } from './usePopState.ts';

/** Listen on the document so that a click or the focus moving outside the control closes it. */
export function useClickOutside(container: RefObject<HTMLElement | null>, open: boolean, close: () => void): void {
    const closing = useRef(close);
    closing.current = close;

    useEffect(() => {
        if (!open) {
            return;
        }
        const outside = (event: Event) => {
            // The mouse's back and forward buttons leave the control to Back and Forward.
            if (event instanceof MouseEvent && HISTORY_BUTTONS.includes(event.button)) {
                return;
            }
            if (container.current !== null && !container.current.contains(event.target as Node)) {
                closing.current();
            }
        };
        document.addEventListener('mousedown', outside);
        document.addEventListener('focusin', outside);
        return () => {
            document.removeEventListener('mousedown', outside);
            document.removeEventListener('focusin', outside);
        };
    }, [container, open]);
}
