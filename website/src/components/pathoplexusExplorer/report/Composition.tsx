import type { FC } from 'react';

import { Bar, frequencyColumns, ReportLink, restLabel, Table, withRest } from './Layout.tsx';
import type { Part } from '../../../pathoplexusExplorer/dataLayer/analyses/breakdown.ts';
import type { Place } from '../../../pathoplexusExplorer/domain/geography.ts';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';
import { sumOf } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { partHref } from '../../../pathoplexusExplorer/pageState/reportKinds.ts';
import { ErrorMessage, Loading } from '../ui/States.tsx';
import { OTHER_COLOR } from '../ui/colors.ts';

const SHOWN = 10;

const REST_KEY = '(rest)';

type CompositionRow = { key: string; label: string; n: number; target?: Part['target'] };

type CompositionProps = {
    parts: readonly Part[] | undefined;
    total: number | undefined;
    /** The failure of a query that the parts or the total need. */
    error: Error | null;
    /** The place and period that the reports linked from the parts keep. */
    where: Place;
    period: Period;
};

/** The pathogens of a report, each linked to its own report. */
export const Composition: FC<CompositionProps> = ({ parts, total, error, where, period }) => {
    if (error !== null) {
        return <ErrorMessage error={error} />;
    }
    if (parts === undefined || total === undefined) {
        return <Loading height='h-32' />;
    }
    const top = Math.max(1, ...parts.map((part) => part.n));
    const rows = withRest<CompositionRow>(parts, SHOWN, (left) => ({
        key: REST_KEY,
        label: restLabel(left.length, 'pathogen', 'pathogens'),
        n: sumOf(left, (part) => part.n),
    }));
    return (
        <Table
            columns={[
                {
                    header: 'Pathogen',
                    cell: (row) =>
                        row.key === REST_KEY ? (
                            <ReportLink muted>{row.label}</ReportLink>
                        ) : (
                            <ReportLink href={partHref(row.target?.what, where, period)}>{row.label}</ReportLink>
                        ),
                },
                ...frequencyColumns<CompositionRow>(total),
                {
                    header: '',
                    width: 'w-40',
                    cell: (row) => (
                        <Bar value={row.n} of={top} color={row.key === REST_KEY ? OTHER_COLOR : undefined} />
                    ),
                },
            ]}
            rows={rows}
            keyOf={(row) => row.key}
        />
    );
};
