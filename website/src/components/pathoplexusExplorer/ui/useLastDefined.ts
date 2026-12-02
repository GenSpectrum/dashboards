import { useRef } from 'react';

/**
 * The value, or while it is undefined the last value that was defined, so that a panel keeps showing its previous
 * content while new content loads.
 */
export function useLastDefined<T>(value: T | undefined): T | undefined {
    const last = useRef(value);
    if (value !== undefined) {
        last.current = value;
    }
    return value ?? last.current;
}
