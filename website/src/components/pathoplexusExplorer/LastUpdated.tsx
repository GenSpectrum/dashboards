import { useEffect, useState, type FC } from 'react';

import { logQueryFailure } from '../../pathoplexusExplorer/dataLayer/hooks/connection.tsx';
import { connect } from '../../pathoplexusExplorer/dataLayer/transport/connection.ts';
import { formatDataVersion } from '../../pathoplexusExplorer/domain/dataVersion.ts';

type LastUpdatedProps = {
    rhydbUrl: string;
};

export const LastUpdated: FC<LastUpdatedProps> = ({ rhydbUrl }) => {
    const [updated, setUpdated] = useState('Loading…');
    // A page that the browser restores from its back/forward cache asks again.
    const [shown, setShown] = useState(0);
    useEffect(() => {
        const restored = (event: PageTransitionEvent) => {
            if (event.persisted) {
                setShown((count) => count + 1);
            }
        };
        window.addEventListener('pageshow', restored);
        return () => window.removeEventListener('pageshow', restored);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        void connect({ url: rhydbUrl })
            .dataVersion({ signal: controller.signal })
            .then((version) => {
                setUpdated(formatDataVersion(version) ?? 'Unavailable');
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    logQueryFailure(error);
                    setUpdated('Unavailable');
                }
            });
        return () => controller.abort();
    }, [rhydbUrl, shown]);

    return <p className='mb-5 text-center text-sm text-slate-700'>Last updated: {updated}</p>;
};
