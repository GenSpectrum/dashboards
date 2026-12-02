import { type FC, useMemo } from 'react';

import { Figure } from './Layout.tsx';
import { mapFigures } from '../../../pathoplexusExplorer/dataLayer/analyses/areas.ts';
import type { Loadable } from '../../../pathoplexusExplorer/dataLayer/hooks/queryResult.ts';
import type { RhydbRow } from '../../../pathoplexusExplorer/dataLayer/transport/row.ts';
import { hasAdmin1Names, type Place } from '../../../pathoplexusExplorer/domain/geography.ts';
import { WORLD_MAP_NAME } from '../../../pathoplexusExplorer/domain/mapGeometry.ts';
import { formatCount, formatProportion } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { ChoroplethMap, MapLegend, type MapValue } from '../reportCharts/ChoroplethMap.tsx';
import { focusLabelOf, focusOf, projectionFor, scaleFor, useGeoFeatures } from '../reportCharts/geo.ts';
import { Async } from '../ui/States.tsx';

export function mapTitleOf(where: Place): string {
    if (where.level !== 'country' && where.level !== 'admin1') {
        return 'Sequences per country';
    }
    return hasAdmin1Names(where.country) ? 'Sequences per province or state' : 'Sequences in this country';
}

type ReportMapProps = {
    where: Place;
    counts: Loadable<{ rows: RhydbRow[]; allRows: RhydbRow[] | undefined }>;
    legend?: string;
};

export const ReportMap: FC<ReportMapProps> = ({ where, counts, legend = 'Sequences per area' }) => {
    const country = where.level === 'country' || where.level === 'admin1' ? where.country : undefined;
    const admin1Level = country !== undefined && hasAdmin1Names(country);
    const map = useGeoFeatures(admin1Level ? country : WORLD_MAP_NAME);

    const rows = counts.data?.rows;
    const model = useMemo(() => {
        const features = map.data;
        if (rows === undefined || features === undefined) {
            return undefined;
        }
        const known = new Set(features.map((feature) => feature.properties.name));
        const { counts: perArea, dots, unshown, total } = mapFigures(rows, admin1Level ? country : undefined, known);
        const values = new Map<string, MapValue>(
            [...perArea].map(([key, n]) => [key, { value: n, tooltip: <div>{formatCount(n)} sequences</div> }]),
        );
        return {
            values,
            features,
            dots,
            focus: focusOf(where, admin1Level),
            focusLabel: focusLabelOf(where, admin1Level),
            unshown,
            total,
            thresholds: scaleFor(perArea.values()),
        };
    }, [rows, map.data, admin1Level, country, where]);

    return (
        <Figure
            caption={
                model === undefined || model.unshown === 0 ? undefined : (
                    <strong>
                        {formatCount(model.unshown)} {model.unshown === 1 ? 'sequence' : 'sequences'} could not be
                        mapped ({formatProportion(model.unshown / Math.max(1, model.total))}).
                    </strong>
                )
            }
        >
            <Async state={{ data: model, error: counts.error ?? map.error }} height='h-[320px]'>
                {(data) => (
                    <div className='flex flex-col gap-1'>
                        <ChoroplethMap
                            features={data.features}
                            values={data.values}
                            thresholds={data.thresholds}
                            focus={data.focus}
                            focusLabel={data.focusLabel}
                            dots={data.dots}
                            height={admin1Level || where.level === 'country' ? 440 : 340}
                            projection={projectionFor(country, { zoomed: admin1Level || where.level === 'country' })}
                        />
                        <MapLegend
                            thresholds={data.thresholds}
                            format={(value) => formatCount(value)}
                            title={legend}
                            focusLabel={data.focusLabel}
                        />
                    </div>
                )}
            </Async>
        </Figure>
    );
};
