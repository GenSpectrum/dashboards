import { useMemo, type FC } from 'react';

import { ChartLegend, Figure, Prose, LEGEND_SHAPE } from './Layout.tsx';
import {
    BREAKDOWN_KIND,
    type BreakdownSpec,
    type Part,
} from '../../../pathoplexusExplorer/dataLayer/analyses/breakdown.ts';
import {
    OTHER_SERIES,
    proportionOverTime,
    seriesOverTime,
} from '../../../pathoplexusExplorer/dataLayer/analyses/timeSeries.ts';
import type { Loadable } from '../../../pathoplexusExplorer/dataLayer/hooks/queryResult.ts';
import type { ReportData } from '../../../pathoplexusExplorer/dataLayer/hooks/useReportData.ts';
import type { ProportionRows } from '../../../pathoplexusExplorer/dataLayer/queries/counts.ts';
import { sumCounts, type RhydbRow } from '../../../pathoplexusExplorer/dataLayer/transport/row.ts';
import { formatCount } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { ProportionOverTime } from '../reportCharts/ProportionOverTime.tsx';
import { BAR_SCALE, StackedBars, type StackedSeries } from '../reportCharts/StackedBars.tsx';
import { Async } from '../ui/States.tsx';
import { MAX_SERIES, OTHER_COLOR, SERIES_COLORS } from '../ui/colors.ts';

function nothingToPlot(rows: readonly RhydbRow[]): string {
    return sumCounts(rows) === 0 ? 'Nothing.' : 'No sequence has a collection date that is precise enough to include.';
}

/** Distinguish undated entries, ranges too wide for a bucket, and entries outside the chart extent. */
function leftOut(left: { undated: number; imprecise: number; offAxis: number }): string | undefined {
    const total = left.undated + left.imprecise + left.offAxis;
    return total === 0
        ? undefined
        : `${formatCount(total)} ${total === 1 ? 'sequence' : 'sequences'} could not be shown.`;
}

type DistributionOverTimeProps = {
    report: ReportData;
    title: string;
    showComposition?: boolean;
};

function distribution(rows: RhydbRow[], parts: readonly Part[], classify: BreakdownSpec['classify']) {
    const chart = seriesOverTime(rows, parts, classify, MAX_SERIES);
    if (chart === undefined) {
        return nothingToPlot(rows);
    }
    const colored = chart.series.filter(({ key }) => key !== OTHER_SERIES);
    const series: StackedSeries[] = chart.series.map(({ key, label, values }) =>
        key === OTHER_SERIES
            ? { key, label: 'Other', color: OTHER_COLOR, values }
            : { key, label, color: SERIES_COLORS[colored.findIndex((entry) => entry.key === key)], values },
    );
    return { buckets: chart.buckets, granularity: chart.granularity, series, note: leftOut(chart) };
}

export const DistributionOverTime: FC<DistributionOverTimeProps> = ({ report, title, showComposition }) => {
    const rows = report.overTime.data;
    const parts = report.breakdown.data;
    const classify = report.spec.data?.classify;
    // A single series needs no legend entry.
    const whole = report.spec.data?.kind === BREAKDOWN_KIND.whole;
    const data = useMemo(
        () =>
            rows === undefined || parts === undefined || classify === undefined
                ? undefined
                : distribution(rows, parts, classify),
        [rows, parts, classify],
    );
    const scales = showComposition === true ? [BAR_SCALE.count, BAR_SCALE.proportion] : [BAR_SCALE.count];
    return (
        <>
            {scales.map((scale) => (
                <Figure key={scale} title={scale === BAR_SCALE.count ? title : 'Composition per period'}>
                    <Async state={{ data, error: report.overTime.error ?? report.breakdown.error }} height='h-[240px]'>
                        {(chart) =>
                            typeof chart === 'string' ? (
                                <Prose>{chart}</Prose>
                            ) : (
                                <div className='flex flex-col gap-2'>
                                    <StackedBars
                                        buckets={chart.buckets}
                                        series={chart.series}
                                        scale={scale}
                                        height={230}
                                        xTitle={`Collection period (${chart.granularity})`}
                                        yTitle={
                                            scale === BAR_SCALE.proportion ? 'Proportion of the period' : 'Sequences'
                                        }
                                    />
                                    <ChartLegend
                                        items={whole ? [] : chart.series.map(({ label, color }) => ({ label, color }))}
                                        note={chart.note}
                                    />
                                </div>
                            )
                        }
                    </Async>
                </Figure>
            ))}
        </>
    );
};

type ProportionFigureProps = {
    title: string;
    state: Loadable<ProportionRows>;
    label: string;
    legend?: string;
    yTitle: string;
};

export const ProportionFigure: FC<ProportionFigureProps> = ({ title, state, label, legend, yTitle }) => {
    return (
        <Figure title={title}>
            <Async state={state} height='h-[220px]'>
                {(rows) => {
                    const trimmed = proportionOverTime(rows);
                    if (trimmed === undefined) {
                        return <Prose>{nothingToPlot(rows.all)}</Prose>;
                    }
                    const color = SERIES_COLORS[0];
                    return (
                        <div className='flex flex-col gap-2'>
                            <ProportionOverTime
                                buckets={trimmed.buckets}
                                series={[
                                    {
                                        key: 'own',
                                        label,
                                        color,
                                        counts: trimmed.proportions,
                                    },
                                ]}
                                height={220}
                                xTitle={`Collection period (${trimmed.granularity})`}
                                yTitle={yTitle}
                            />
                            <ChartLegend
                                items={[
                                    { label: legend ?? label, color, shape: LEGEND_SHAPE.line },
                                    { label: '95% interval', color, shape: LEGEND_SHAPE.band },
                                ]}
                                note={leftOut(trimmed)}
                            />
                        </div>
                    );
                }}
            </Async>
        </Figure>
    );
};
