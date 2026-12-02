import { type FC, useMemo } from 'react';

import { Citation } from './Citation.tsx';
import { Composition } from './Composition.tsx';
import { DistributionOverTime } from './DistributionOverTime.tsx';
import { GeographicDistribution } from './GeographicDistribution.tsx';
import { KeyFigures, Section } from './Layout.tsx';
import { mapTitleOf } from './ReportMap.tsx';
import { ReportMetadataSections } from './ReportMetadataSections.tsx';
import { ReportShell } from './ReportShell.tsx';
import { spreadFigure } from './spread.ts';
import type { ReportEntries } from '../../../pathoplexusExplorer/dataLayer/hooks/useEntries.ts';
import { useReportData } from '../../../pathoplexusExplorer/dataLayer/hooks/useReportData.ts';
import { placePhrase } from '../../../pathoplexusExplorer/domain/geography.ts';
import type { ReportRef } from '../../../pathoplexusExplorer/domain/reports.ts';
import { formatCount, formatProportion } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { ALL } from '../../../pathoplexusExplorer/domain/subject.ts';
import { ErrorMessage } from '../ui/States.tsx';

type LocationReportProps = { reference: ReportRef & { kind: 'location' }; entries: ReportEntries };

export const LocationReport: FC<LocationReportProps> = ({ reference, entries }) => {
    const { period, where } = reference;
    const scope = useMemo(() => ({ what: ALL, where, period }), [where, period]);
    const report = useReportData(scope);
    const summary = report.summary.data;
    const datasetError = report.summary.error ?? report.breakdown.error ?? entries.terms.error;
    const grouped = report.breakdown.data;
    const parts = grouped ?? [];
    const total = summary?.n ?? 0;
    const pathogens = parts.length;
    const mapRows = report.map.data?.rows;

    return (
        <ReportShell reference={reference}>
            <Section
                number={1}
                title='Dataset'
                lead={
                    datasetError !== null ? (
                        <ErrorMessage error={datasetError} />
                    ) : summary === undefined || report.breakdown.data === undefined ? (
                        'Counting the sequences…'
                    ) : (
                        <>
                            <strong>Pathoplexus</strong> holds <strong>{formatCount(total)}</strong> sequences whose
                            samples were collected {placePhrase(where)}
                            {period.from !== undefined || period.to !== undefined ? ' in this period' : ''}, of{' '}
                            {formatCount(pathogens)} {pathogens === 1 ? 'pathogen' : 'pathogens'}, submitted by{' '}
                            {formatCount(summary.groups)}{' '}
                            {summary.groups === 1 ? 'submitting group' : 'submitting groups'}.
                            {parts.length > 0 && total > 0 && (
                                <>
                                    {' '}
                                    {parts[0].label} accounts for {formatProportion(parts[0].n / total)} of them
                                    {parts.length > 1 &&
                                        `, ${parts[1].label} for ${formatProportion(parts[1].n / total)}`}
                                    .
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
                        {
                            label: 'Pathogens',
                            value: report.breakdown.data === undefined ? '…' : formatCount(pathogens),
                        },
                        spreadFigure(where, mapRows, summary?.countries),
                        {
                            label: 'Submitting groups',
                            value: summary === undefined ? '…' : formatCount(summary.groups),
                        },
                    ]}
                />
            </Section>

            <Section number={2} title='Pathogens'>
                <Composition
                    parts={grouped}
                    total={summary?.n}
                    error={report.breakdown.error ?? report.summary.error}
                    where={where}
                    period={period}
                />
            </Section>

            <Section number={3} title='Distribution over time'>
                <DistributionOverTime report={report} title='Sequences by pathogen' showComposition />
            </Section>

            <GeographicDistribution number={4} reference={reference} counts={report.map} legend={mapTitleOf(where)} />

            <ReportMetadataSections first={5} metadata={report} dates={report.overTime} />
        </ReportShell>
    );
};
