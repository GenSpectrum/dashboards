import { type FC, useCallback, useMemo } from 'react';

import { Citation } from './Citation.tsx';
import { DistributionOverTime, ProportionFigure } from './DistributionOverTime.tsx';
import { GeographicDistribution } from './GeographicDistribution.tsx';
import { KeyFigures, numberSections, Prose, ReportLink, Section, Table, ALIGN } from './Layout.tsx';
import { classificationRows, LineageTree, type TreeEntry } from './LineageTree.tsx';
import { nomenclatureNote } from './Nomenclature.tsx';
import { mapTitleOf } from './ReportMap.tsx';
import { ReportMetadataSections } from './ReportMetadataSections.tsx';
import { ReportShell } from './ReportShell.tsx';
import { spreadFigure, spreadPhrase } from './spread.ts';
import { BREAKDOWN_KIND } from '../../../pathoplexusExplorer/dataLayer/analyses/breakdown.ts';
import {
    DEFINING,
    PARENT_MAX,
    type LineageMutations,
} from '../../../pathoplexusExplorer/dataLayer/analyses/mutations.ts';
import { collectionDatesOf } from '../../../pathoplexusExplorer/dataLayer/analyses/summary.ts';
import { type Loadable } from '../../../pathoplexusExplorer/dataLayer/hooks/queryResult.ts';
import { useLineageHierarchy } from '../../../pathoplexusExplorer/dataLayer/hooks/resolvedScope.ts';
import type { ReportEntries } from '../../../pathoplexusExplorer/dataLayer/hooks/useEntries.ts';
import { useLineageMutations, useLineageProportion } from '../../../pathoplexusExplorer/dataLayer/hooks/useLineage.ts';
import { useReportData } from '../../../pathoplexusExplorer/dataLayer/hooks/useReportData.ts';
import { collectionBoundPhrase } from '../../../pathoplexusExplorer/domain/dates.ts';
import type { Place } from '../../../pathoplexusExplorer/domain/geography.ts';
import { NO_HIERARCHY, type Hierarchy } from '../../../pathoplexusExplorer/domain/lineages.ts';
import { hasMutationProfile } from '../../../pathoplexusExplorer/domain/reference.ts';
import type { ReportRef } from '../../../pathoplexusExplorer/domain/reports.ts';
import type { Period } from '../../../pathoplexusExplorer/domain/scope.ts';
import { formatCount, formatIndex, formatProportion } from '../../../pathoplexusExplorer/domain/statistics.ts';
import {
    stepsOf,
    isPathogenNode,
    levelOf,
    subjectAncestors,
    subjectLabel,
    parentSubject,
    proportionBaseOf,
    type PathogenNode,
    type Subject,
} from '../../../pathoplexusExplorer/domain/subject.ts';
import { mutationLabel } from '../../../pathoplexusExplorer/domain/variant.ts';
import { subjectFor } from '../../../pathoplexusExplorer/pageState/reportAddress.ts';
import { hrefOf } from '../../../pathoplexusExplorer/pageState/reportKinds.ts';
import { Async, ErrorMessage } from '../ui/States.tsx';

const SHOWN_MUTATIONS = 10;

type LineageReportProps = { reference: ReportRef & { kind: 'lineage' }; entries: ReportEntries };

export const LineageReport: FC<LineageReportProps> = ({ reference, entries }) => {
    const { period, where, what } = reference;
    const scope = useMemo(() => ({ what, where, period }), [what, where, period]);
    const report = useReportData(scope);
    const hierarchy = useLineageHierarchy().data ?? NO_HIERARCHY;
    const parent = parentSubject(what, hierarchy);
    // Compare mutations only across scopes that share the same reference.
    const mutations = useLineageMutations({ what, where, period });
    const proportion = useLineageProportion({ what, where, period });
    const base = useMemo(() => proportionBaseOf(what), [what]);
    const summary = report.summary.data;
    const datasetError = report.summary.error ?? report.overTime.error ?? entries.terms.error;
    const dateRows = report.overTime.data;
    const dates = useMemo(() => (dateRows === undefined ? undefined : collectionDatesOf(dateRows)), [dateRows]);
    const total = summary?.n ?? 0;
    const grouped = report.breakdown.data;
    const children = useMemo(() => grouped ?? [], [grouped]);
    const spec = report.spec.data;
    const level = spec?.title ?? 'Sublineage';
    const classification = spec?.kind === BREAKDOWN_KIND.classification;
    const profiled = hasMutationProfile(what);
    const numbers = numberSections([
        'dataset',
        'hierarchy',
        profiled && 'mutations',
        'overTime',
        'geography',
        'metadata',
    ]);

    const lineageHref = useCallback(
        (node: Subject) => hrefOf({ kind: 'lineage', what: node, where, period }),
        [where, period],
    );
    const ancestors = useMemo(
        () => ancestorEntries(what, hierarchy, (node) => entryHref(node, where, period, lineageHref)),
        [what, hierarchy, where, period, lineageHref],
    );
    const rows = useMemo(
        () =>
            classificationRows({
                ancestors,
                subject: { label: subjectLabel(what) },
                spec,
                parts: children,
                total: summary?.n,
                href: lineageHref,
                what: level.toLowerCase(),
            }),
        [ancestors, what, spec, children, summary?.n, lineageHref, level],
    );

    return (
        <ReportShell reference={reference}>
            <Section
                number={numbers.dataset}
                title='Dataset'
                lead={
                    datasetError !== null ? (
                        <ErrorMessage error={datasetError} />
                    ) : summary === undefined || dates === undefined ? (
                        'Counting the sequences…'
                    ) : (
                        <>
                            <strong>Pathoplexus</strong> holds <strong>{formatCount(total)}</strong> sequences assigned
                            to {subjectLabel(what)}, {spreadPhrase(where, report.map.data?.rows, summary.countries)}
                            {dates !== null &&
                                `, the first collected ${collectionBoundPhrase(dates.earliestFrom, dates.earliestTo)} and the last collected ${collectionBoundPhrase(dates.latestFrom, dates.latestTo)}`}
                            .{parent !== undefined && ` It lies within ${subjectLabel(parent)}.`}
                            <Citation reference={reference} entries={entries} />
                        </>
                    )
                }
            >
                <KeyFigures
                    figures={[
                        { label: 'Sequences', value: summary === undefined ? '…' : formatCount(total) },
                        spreadFigure(where, report.map.data?.rows, summary?.countries),
                        {
                            label: 'Submitting groups',
                            value: summary === undefined ? '…' : formatCount(summary.groups),
                        },
                    ]}
                />
            </Section>

            <Section number={numbers.hierarchy} title='Lineage hierarchy' lead={nomenclatureNote(what)}>
                <LineageTree
                    rows={grouped === undefined ? undefined : rows}
                    total={summary?.n}
                    title={classification ? level : (lastLevelOf(what) ?? level)}
                    error={report.breakdown.error ?? report.summary.error}
                />
            </Section>

            {profiled && (
                <MutationsSection
                    number={numbers.mutations}
                    state={mutations}
                    what={what}
                    where={where}
                    period={period}
                />
            )}

            <Section number={numbers.overTime} title='Distribution over time'>
                <DistributionOverTime
                    report={report}
                    title={`Sequences${classification && children.length > 0 ? ` by ${level.toLowerCase()}` : ''}`}
                />
                {base !== undefined && (
                    <ProportionFigure
                        title={`Proportion of ${subjectLabel(base)}`}
                        state={proportion}
                        label={subjectLabel(what)}
                        yTitle={`Proportion of ${subjectLabel(base)}`}
                    />
                )}
            </Section>

            <GeographicDistribution
                number={numbers.geography}
                reference={reference}
                counts={report.map}
                legend={`${subjectLabel(what)} ${mapTitleOf(where).toLowerCase()}`}
            />

            <ReportMetadataSections first={numbers.metadata} metadata={report} dates={report.overTime} />
        </ReportShell>
    );
};

type MutationsSectionProps = {
    number: number;
    state: Loadable<LineageMutations>;
    what: Subject;
    where: Place;
    period: Period;
};

const MutationsSection: FC<MutationsSectionProps> = ({ number, state, what, where, period }) => (
    <Section number={number} title='Mutations'>
        <Async state={state} height='h-32'>
            {(data) => (
                <div className='flex flex-col gap-3'>
                    <Table
                        columns={[
                            {
                                header: 'Mutation',
                                cell: (row) => (
                                    <ReportLink
                                        href={hrefOf({
                                            kind: 'mutations',
                                            what: subjectFor('mutations', what) ?? what,
                                            where,
                                            query: mutationLabel(row),
                                            period,
                                        })}
                                    >
                                        {mutationLabel(row)}
                                    </ReportLink>
                                ),
                            },
                            {
                                header: 'Sequences',
                                align: ALIGN.right,
                                width: 'w-24',
                                cell: (row) => formatCount(row.count),
                            },
                            {
                                header: 'Proportion',
                                align: ALIGN.right,
                                width: 'w-24',
                                cell: (row) => formatProportion(row.proportion),
                            },
                            {
                                header: 'Jaccard index',
                                align: ALIGN.right,
                                width: 'w-28',
                                cell: (row) => (row.jaccard === undefined ? '—' : formatIndex(row.jaccard)),
                            },
                        ]}
                        rows={data.common.slice(0, SHOWN_MUTATIONS)}
                        keyOf={(row) => row.key}
                    />
                    <Prose>
                        There are a total of {formatCount(data.totals.nucleotide)} nucleotide{' '}
                        {data.totals.nucleotide === 1 ? 'mutation' : 'mutations'} and{' '}
                        {formatCount(data.totals.aminoAcid)} amino acid{' '}
                        {data.totals.aminoAcid === 1 ? 'mutation' : 'mutations'} present in &gt;50% of the sequences
                        compared to the reference genome. Proportions are calculated by dividing by the number of
                        sequences that have coverage at the respective position.
                    </Prose>
                    {data.comparison !== undefined && (
                        <Prose>
                            The following mutations are in at least {formatProportion(DEFINING)} of {subjectLabel(what)}{' '}
                            and in fewer than {formatProportion(PARENT_MAX)} of the rest of{' '}
                            {subjectLabel(data.comparison.parent)}:{' '}
                            {data.comparison.defining.length === 0
                                ? 'none'
                                : data.comparison.defining.map((row) => mutationLabel(row)).join(', ')}
                            .
                        </Prose>
                    )}
                </div>
            )}
        </Async>
    </Section>
);

function ancestorEntries(what: Subject, hierarchy: Hierarchy, href: (node: PathogenNode) => string): TreeEntry[] {
    return subjectAncestors(what, hierarchy)
        .filter(isPathogenNode)
        .map((node) => ({ label: subjectLabel(node), href: href(node) }));
}

function entryHref(node: PathogenNode, where: Place, period: Period, lineageHref: (node: Subject) => string): string {
    return node.kind === 'subtype' ? lineageHref(node) : hrefOf({ kind: 'virus', what: node, where, period });
}

/** The level of the lineage that a report is about. */
function lastLevelOf(what: Subject): string | undefined {
    if (what.kind !== 'subtype') {
        return undefined;
    }
    const last = stepsOf(what).at(-1);
    return last === undefined ? undefined : levelOf(what.pathogen, last.column)?.label;
}
