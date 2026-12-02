import type { FC } from 'react';

import { Bar, frequencyColumns, ReportLink, restLabel, Subsection, Table } from './Layout.tsx';
import { credits, submittingGroups, type Credit } from '../../../pathoplexusExplorer/dataLayer/analyses/metadata.ts';
import type { Loadable } from '../../../pathoplexusExplorer/dataLayer/hooks/queryResult.ts';
import { CREDITS_SHOWN } from '../../../pathoplexusExplorer/dataLayer/hooks/useReportData.ts';
import { COLUMNS } from '../../../pathoplexusExplorer/dataLayer/queries/columns.ts';
import type { RankedValues } from '../../../pathoplexusExplorer/dataLayer/queries/rankedValues.ts';
import type { RhydbRow } from '../../../pathoplexusExplorer/dataLayer/transport/row.ts';
import { sumOf } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { Async } from '../ui/States.tsx';
import { OTHER_COLOR } from '../ui/colors.ts';

type SubmittersProps = {
    groups: Loadable<RhydbRow[]>;
    authors: Loadable<RankedValues>;
    affiliations: Loadable<RankedValues>;
};

export const Submitters: FC<SubmittersProps> = ({ groups, authors, affiliations }) => {
    return (
        <>
            <Subsection title='Submitting groups'>
                <Async state={groups} height='h-24'>
                    {(rows) => {
                        const entries = submittingGroups(rows);
                        return (
                            <CreditTable
                                entries={entries}
                                total={sumOf(entries, (entry) => entry.n)}
                                values={entries.length}
                                heading='Submitting group'
                                singular='group'
                                plural='groups'
                                shown={SHOWN_GROUPS}
                            />
                        );
                    }}
                </Async>
            </Subsection>
            <Subsection title='Author affiliations'>
                <RankedCredits
                    state={affiliations}
                    column={COLUMNS.affiliations}
                    heading='Affiliations'
                    singular='affiliation'
                    plural='affiliations'
                />
            </Subsection>
            <Subsection title='Authors'>
                <RankedCredits
                    state={authors}
                    column={COLUMNS.authors}
                    heading='Authors'
                    singular='author list'
                    plural='author lists'
                />
            </Subsection>
        </>
    );
};

const SHOWN_GROUPS = 8;

type CreditRow = Credit & { rest?: boolean };

type CreditTableProps = {
    entries: CreditRow[];
    /** The values that `entries` start with, and the sequences that they have together. */
    values: number;
    total: number;
    /** The sequences without a value, shown after the values. */
    unrecorded?: number;
    heading: string;
    singular: string;
    plural: string;
    shown?: number;
};

type RankedCreditsProps = Pick<CreditTableProps, 'heading' | 'singular' | 'plural'> & {
    state: Loadable<RankedValues>;
    column: string;
};

const RankedCredits: FC<RankedCreditsProps> = ({ state, column, ...labels }) => (
    <Async state={state} height='h-24'>
        {({ rows, values, total, unrecorded }) => (
            <CreditTable
                {...labels}
                entries={credits(rows, column)}
                values={values}
                total={total}
                unrecorded={unrecorded}
            />
        )}
    </Async>
);

const CreditTable: FC<CreditTableProps> = ({
    entries,
    values,
    total,
    unrecorded = 0,
    heading,
    singular,
    plural,
    shown = CREDITS_SHOWN,
}) => {
    const printed = entries.slice(0, shown);
    const top = Math.max(1, ...printed.map((entry) => entry.n));
    const left = values - printed.length;
    if (left > 0) {
        printed.push({
            label: restLabel(left, singular, plural),
            n: total - sumOf(printed, (entry) => entry.n),
            rest: true,
        });
    }
    if (unrecorded > 0) {
        printed.push({ label: 'Unknown', n: unrecorded });
    }
    return (
        <Table
            columns={[
                { header: heading, cell: (row) => <ReportLink muted={row.rest === true}>{row.label}</ReportLink> },
                ...frequencyColumns<CreditRow>(total + unrecorded),
                {
                    header: '',
                    width: 'w-32',
                    cell: (row) => <Bar value={row.n} of={top} color={row.rest === true ? OTHER_COLOR : undefined} />,
                },
            ]}
            rows={printed}
            keyOf={(row) => row.label}
        />
    );
};
