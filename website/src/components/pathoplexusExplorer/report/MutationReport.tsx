import type { FC } from 'react';

import { AreasTable, unplacedNote } from './AreasTable.tsx';
import { Citation } from './Citation.tsx';
import { ProportionFigure } from './DistributionOverTime.tsx';
import { GenomePosition } from './GenomePosition.tsx';
import {
    Bar,
    KeyFigures,
    numberSections,
    Prose,
    ReportLink,
    restLabel,
    Section,
    Table,
    withRest,
    ALIGN,
} from './Layout.tsx';
import { nomenclatureNote } from './Nomenclature.tsx';
import { ReportMap } from './ReportMap.tsx';
import { ReportMetadataSections } from './ReportMetadataSections.tsx';
import { ReportShell } from './ReportShell.tsx';
import { plural, spreadFigure } from './spread.ts';
import { areaLevelBelow, hasPlacesBelow } from '../../../pathoplexusExplorer/dataLayer/analyses/areas.ts';
import type { LineageCount } from '../../../pathoplexusExplorer/dataLayer/analyses/breakdown.ts';
import type { MutationCounts } from '../../../pathoplexusExplorer/dataLayer/analyses/positions.ts';
import { countryCounts, submittingGroupCount } from '../../../pathoplexusExplorer/dataLayer/analyses/summary.ts';
import { firstErrorOf, type Loadable } from '../../../pathoplexusExplorer/dataLayer/hooks/queryResult.ts';
import type { ReportEntries } from '../../../pathoplexusExplorer/dataLayer/hooks/useEntries.ts';
import {
    useMutationReportData,
    type MutationCheck,
    type ResolvedQuery,
} from '../../../pathoplexusExplorer/dataLayer/hooks/useMutation.ts';
import type { RhydbRow } from '../../../pathoplexusExplorer/dataLayer/transport/row.ts';
import type { Genome } from '../../../pathoplexusExplorer/domain/genes.ts';
import type { Place } from '../../../pathoplexusExplorer/domain/geography.ts';
import { UNASSIGNED } from '../../../pathoplexusExplorer/domain/lineages.ts';
import type { ReportRef } from '../../../pathoplexusExplorer/domain/reports.ts';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';
import { formatCount, formatProportion, LOW_COUNT, sumOf } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { subjectTitle, type Subject } from '../../../pathoplexusExplorer/domain/subject.ts';
import { hrefOf } from '../../../pathoplexusExplorer/pageState/reportKinds.ts';
import { Async, ErrorMessage, Loading } from '../ui/States.tsx';
import { OTHER_COLOR } from '../ui/colors.ts';
import { useMissingPage } from '../ui/useMissingPage.ts';

const SHOWN = 12;

type MutationReportProps = {
    reference: ReportRef & { kind: 'mutations' };
    entries: ReportEntries;
    check: MutationCheck;
};

/** Count nothing until the query is known to resolve on the reference genome. */
export const MutationReport: FC<MutationReportProps> = ({ reference, entries, check }) => {
    const { resolution, genome, beyondGenome } = check;
    const invalid = resolution.data?.invalid === true;
    useMissingPage(invalid);
    if (invalid) {
        return null;
    }
    if (beyondGenome !== undefined) {
        return (
            <ReportShell reference={reference}>
                <Prose>{beyondGenome}</Prose>
            </ReportShell>
        );
    }
    const resolved = resolution.data?.resolved;
    const error = firstErrorOf([resolution, genome]);
    if (resolved === undefined || genome.data === undefined || error !== null) {
        return (
            <ReportShell reference={reference}>
                {error === null ? <Loading /> : <ErrorMessage error={error} />}
            </ReportShell>
        );
    }
    return <MutationReportBody reference={reference} entries={entries} resolved={resolved} genome={genome.data} />;
};

type MutationReportBodyProps = {
    reference: ReportRef & { kind: 'mutations' };
    entries: ReportEntries;
    resolved: ResolvedQuery;
    genome: Genome;
};

const MutationReportBody: FC<MutationReportBodyProps> = ({ reference, entries, resolved, genome }) => {
    const { where, period, what } = reference;
    const report = useMutationReportData({ report: reference, resolved, genome });
    const { level, covered, map, metadata } = report;
    const positions = report.positions.data ?? [];
    const numbers = numberSections([
        'dataset',
        'position',
        level !== undefined && 'classification',
        'overTime',
        'geography',
        'metadata',
    ]);

    if (report.positions.data === undefined) {
        return (
            <ReportShell reference={reference}>
                {report.positions.error === null ? <Loading /> : <ErrorMessage error={report.positions.error} />}
            </ReportShell>
        );
    }

    return (
        <ReportShell reference={reference}>
            <DatasetSection
                number={numbers.dataset}
                reference={reference}
                entries={entries}
                totals={report.totals}
                error={report.dates.error ?? entries.terms.error}
                positionCount={positions.length}
                single={report.single}
                map={map.data}
                groups={metadata.groups.data}
            />

            <Section number={numbers.position} title='Position on the genome'>
                <GenomePosition genome={genome} mutations={positions} insertions={resolved.insertions} />
            </Section>

            {level !== undefined && (
                <ClassificationSection
                    number={numbers.classification}
                    level={level}
                    what={what}
                    where={where}
                    period={period}
                    state={report.lineages}
                    covered={covered}
                />
            )}

            <Section number={numbers.overTime} title='Distribution over time'>
                <ProportionFigure
                    title='Proportion over time'
                    state={report.proportionOverTime}
                    label={reference.query}
                    legend={`${reference.query}, proportion of ${subjectTitle(what)} sequences${covered ? ' with coverage' : ''}`}
                    yTitle={covered ? 'Proportion with coverage' : `Proportion of ${subjectTitle(what)}`}
                />
            </Section>

            <Section number={numbers.geography} title='Geographic distribution'>
                <ReportMap where={where} counts={map} legend={`Sequences with ${reference.query}`} />
                {hasPlacesBelow(where) && (
                    <Async state={report.areas} height='h-32'>
                        {({ areas, carriers }) => (
                            <AreasTable
                                level={areaLevelBelow(where)}
                                linkTo={(place) =>
                                    hrefOf({ kind: 'mutations', what, where: place, query: reference.query, period })
                                }
                                areas={areas}
                                footnote={unplacedNote(carriers - sumOf(areas, (area) => area.own), carriers)}
                                period={period}
                                countHeader='Count'
                                ofHeader={covered ? 'Coverage' : 'Sequences'}
                            />
                        )}
                    </Async>
                )}
            </Section>

            <ReportMetadataSections first={numbers.metadata} metadata={metadata} dates={report.dates} />
        </ReportShell>
    );
};

type DatasetSectionProps = {
    number: number;
    reference: ReportRef & { kind: 'mutations' };
    entries: ReportEntries;
    totals: { own: number; all: number } | undefined;
    /** The failure of a query that the totals or the data use terms need. */
    error: Error | null;
    positionCount: number;
    single: MutationCounts | undefined;
    map: { rows: RhydbRow[]; allRows: RhydbRow[] | undefined } | undefined;
    groups: RhydbRow[] | undefined;
};

const DatasetSection: FC<DatasetSectionProps> = ({
    number,
    reference,
    entries,
    totals,
    error,
    positionCount,
    single,
    map,
    groups,
}) => {
    const what = reference.what;
    return (
        <Section
            number={number}
            title='Dataset'
            lead={
                error !== null ? (
                    <ErrorMessage error={error} />
                ) : totals === undefined ? (
                    `Counting the ${subjectTitle(what)} sequences that have ${reference.query}…`
                ) : (
                    <>
                        <strong>{formatCount(totals.own)}</strong> {subjectTitle(what)}{' '}
                        {totals.own === 1 ? 'sequence has' : 'sequences have'} {reference.query}, out of{' '}
                        {formatCount(totals.all)} in the selection.
                        {single !== undefined && single.coverage > 0 && (
                            <>
                                {' '}
                                The position has coverage in {formatCount(single.coverage)} sequences,{' '}
                                {formatProportion(single.count / single.coverage)} of which have the mutation.
                                {single.missing + single.ambiguous > 0 &&
                                    ` In ${formatCount(single.missing + single.ambiguous)} it is uncovered.`}
                            </>
                        )}
                        {positionCount > 1 &&
                            ` Each of the ${formatCount(positionCount)} positions is counted against the sequences covering it.`}
                        <Citation reference={reference} entries={entries} />
                    </>
                )
            }
        >
            <KeyFigures
                figures={[
                    { label: 'Sequences', value: totals === undefined ? '…' : formatCount(totals.own) },
                    ...(single === undefined
                        ? []
                        : [
                              {
                                  label: 'Proportion with coverage',
                                  value: single.coverage === 0 ? '—' : formatProportion(single.count / single.coverage),
                                  note:
                                      single.coverage === 0
                                          ? 'no sequence covers the position'
                                          : `of ${formatCount(single.coverage)} sequences`,
                              },
                          ]),
                    spreadFigure(
                        reference.where,
                        map?.rows,
                        map === undefined ? undefined : countryCounts(map.rows).size,
                    ),
                    {
                        label: 'Submitting groups',
                        value: groups === undefined ? '…' : formatCount(submittingGroupCount(groups)),
                    },
                ]}
            />
        </Section>
    );
};

type ClassificationSectionProps = {
    number: number;
    level: { column: string; label: string };
    what: Subject;
    where: Place;
    period: Period;
    state: Loadable<(LineageCount & { rest?: boolean })[]>;
    covered: boolean;
};

const ClassificationSection: FC<ClassificationSectionProps> = ({
    number,
    level,
    what,
    where,
    period,
    state,
    covered,
}) => (
    <Section number={number} title={plural(level.label)} lead={nomenclatureNote(what)}>
        <Async state={state} height='h-32'>
            {(lineages) => (
                <Table
                    columns={[
                        {
                            header: level.label,
                            cell: (row) => (
                                <ReportLink
                                    href={
                                        row.what === undefined
                                            ? undefined
                                            : hrefOf({ kind: 'lineage', what: row.what, where, period })
                                    }
                                    muted={row.rest === true}
                                >
                                    {labelOfValue(row.value)}
                                </ReportLink>
                            ),
                        },
                        { header: 'Count', align: ALIGN.right, width: 'w-20', cell: (row) => formatCount(row.own) },
                        {
                            header: covered ? 'Coverage' : 'Sequences',
                            align: ALIGN.right,
                            width: 'w-24',
                            cell: (row) => formatCount(row.all),
                        },
                        {
                            header: 'Proportion',
                            align: ALIGN.right,
                            width: 'w-20',
                            cell: (row) => (row.all === 0 ? '—' : formatProportion(row.own / row.all)),
                        },
                        {
                            header: '',
                            width: 'w-24',
                            cell: (row) => (
                                <Bar
                                    value={row.all < LOW_COUNT ? undefined : row.own}
                                    of={Math.max(1, row.all)}
                                    color={row.rest === true ? OTHER_COLOR : undefined}
                                />
                            ),
                        },
                    ]}
                    rows={withRest(
                        lineages,
                        SHOWN,
                        (left) => ({
                            value: restLabel(left.length, level.label.toLowerCase(), plural(level.label.toLowerCase())),
                            own: sumOf(left, (entry) => entry.own),
                            all: sumOf(left, (entry) => entry.all),
                            rest: true,
                        }),
                        (row) => row.value === UNASSIGNED,
                    )}
                    keyOf={(row) => row.value}
                />
            )}
        </Async>
    </Section>
);

function labelOfValue(value: string): string {
    return value === UNASSIGNED ? 'Unassigned' : value;
}
