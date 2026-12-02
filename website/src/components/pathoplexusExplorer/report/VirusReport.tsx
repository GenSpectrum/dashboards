import { type FC, useCallback, useMemo } from 'react';

import { Citation } from './Citation.tsx';
import { Composition } from './Composition.tsx';
import { DistributionOverTime } from './DistributionOverTime.tsx';
import { GeographicDistribution } from './GeographicDistribution.tsx';
import { KeyFigures, numberSections, Section } from './Layout.tsx';
import { classificationRows, LineageTree } from './LineageTree.tsx';
import { nomenclatureNote } from './Nomenclature.tsx';
import { mapTitleOf } from './ReportMap.tsx';
import { ReportMetadataSections } from './ReportMetadataSections.tsx';
import { ReportShell } from './ReportShell.tsx';
import { plural, spreadFigure, spreadPhrase } from './spread.ts';
import { BREAKDOWN_KIND } from '../../../pathoplexusExplorer/dataLayer/analyses/breakdown.ts';
import type { ReportEntries } from '../../../pathoplexusExplorer/dataLayer/hooks/useEntries.ts';
import { useReportData } from '../../../pathoplexusExplorer/dataLayer/hooks/useReportData.ts';
import type { ReportRef } from '../../../pathoplexusExplorer/domain/reports.ts';
import { formatCount, formatProportion } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { subjectPhrase, subjectTitle, type Subject } from '../../../pathoplexusExplorer/domain/subject.ts';
import { partHref } from '../../../pathoplexusExplorer/pageState/reportKinds.ts';
import { Async, ErrorMessage } from '../ui/States.tsx';

type VirusReportProps = { reference: ReportRef & { kind: 'virus' }; entries: ReportEntries };

export const VirusReport: FC<VirusReportProps> = ({ reference, entries }) => {
    const { period, where } = reference;
    const scope = useMemo(() => ({ what: reference.what, where, period }), [reference.what, where, period]);
    const report = useReportData(scope);
    const summary = report.summary.data;
    const datasetError = report.summary.error ?? entries.terms.error;
    const grouped = report.breakdown.data;
    const parts = useMemo(() => grouped ?? [], [grouped]);
    const total = summary?.n ?? 0;
    const spec = report.spec.data;
    const level = spec?.title ?? 'Subtype';
    // A subject without a finer level has no section on its parts.
    const divided = spec?.kind !== BREAKDOWN_KIND.whole;
    const numbers = numberSections(['dataset', divided && 'parts', 'overTime', 'geography', 'metadata']);
    const href = useCallback((node: Subject) => partHref(node, where, period), [where, period]);
    const rows = useMemo(
        () =>
            classificationRows({
                subject: { label: subjectTitle(reference.what) },
                spec,
                parts,
                total: summary?.n,
                href,
                what: level.toLowerCase(),
            }),
        [reference.what, spec, parts, summary?.n, href, level],
    );
    const mapRows = report.map.data?.rows;
    // Unassigned sequences are no level of their own.
    const common = parts.find((part) => !part.residual);

    // The sections and their titles depend on what the report splits its sequences by.
    if (spec === undefined) {
        return (
            <ReportShell reference={reference}>
                <Async state={report.spec}>{() => null}</Async>
            </ReportShell>
        );
    }

    return (
        <ReportShell reference={reference}>
            <Section
                number={numbers.dataset}
                title='Dataset'
                lead={
                    datasetError !== null ? (
                        <ErrorMessage error={datasetError} />
                    ) : summary === undefined ? (
                        'Counting the sequences…'
                    ) : (
                        <>
                            <strong>Pathoplexus</strong> holds <strong>{formatCount(total)}</strong>{' '}
                            {heldPhrase(reference.what)} {spreadPhrase(where, mapRows, summary.countries)}, submitted by{' '}
                            {formatCount(summary.groups)} submitting {summary.groups === 1 ? 'group' : 'groups'}.
                            {divided && common !== undefined && total > 0 && (
                                <>
                                    {' '}
                                    The most common {level.toLowerCase()} is {common.label}, at{' '}
                                    {formatProportion(common.n / total)}.
                                </>
                            )}
                            <Citation reference={reference} entries={entries} />
                        </>
                    )
                }
            >
                <KeyFigures
                    figures={[
                        { label: 'Sequences', value: summary === undefined ? '…' : formatCount(total) },
                        spreadFigure(where, mapRows, summary?.countries),
                        // A breakdown shows one classification level, so its row count is not a count of all lineages.
                        ...(spec.kind !== BREAKDOWN_KIND.pathogen
                            ? []
                            : [
                                  {
                                      label: plural(level),
                                      value: grouped === undefined ? '…' : formatCount(parts.length),
                                  },
                              ]),
                    ]}
                />
            </Section>

            {divided && (
                <Section
                    number={numbers.parts}
                    title={plural(level)}
                    lead={spec.kind === BREAKDOWN_KIND.classification ? nomenclatureNote(reference.what) : undefined}
                >
                    {spec.kind === BREAKDOWN_KIND.classification ? (
                        <LineageTree
                            rows={grouped === undefined ? undefined : rows}
                            total={summary?.n}
                            title={level}
                            error={report.breakdown.error ?? report.summary.error}
                        />
                    ) : (
                        <Composition
                            parts={grouped}
                            total={summary?.n}
                            error={report.breakdown.error ?? report.summary.error}
                            where={where}
                            period={period}
                        />
                    )}
                </Section>
            )}

            <Section number={numbers.overTime} title='Distribution over time'>
                <DistributionOverTime
                    report={report}
                    title={divided ? `Sequences by ${level.toLowerCase()}` : 'Sequences'}
                    showComposition={divided}
                />
            </Section>

            <GeographicDistribution
                number={numbers.geography}
                reference={reference}
                counts={report.map}
                legend={`${subjectPhrase(reference.what)}: ${mapTitleOf(where).toLowerCase()}`}
            />

            <ReportMetadataSections first={numbers.metadata} metadata={report} dates={report.overTime} />
        </ReportShell>
    );
};

function heldPhrase(what: Subject): string {
    return what.kind === 'group'
        ? `sequences of the ${what.group.label.toLowerCase()} pathogens`
        : `${subjectTitle(what)} sequences`;
}
