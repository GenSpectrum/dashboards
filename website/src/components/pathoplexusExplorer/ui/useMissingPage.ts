import { useEffect } from 'react';

/** Sends an address that does not exist to the missing page, without adding to the history. */
export function useMissingPage(missing: boolean): void {
    useEffect(() => {
        if (missing) {
            window.location.replace('/404');
        }
    }, [missing]);
}
