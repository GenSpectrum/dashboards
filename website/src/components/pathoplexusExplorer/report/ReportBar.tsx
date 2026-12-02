import { type FC, useMemo } from 'react';

import { MutationBox } from './MutationBox.tsx';
import { useCountryMenu, useLevelMenus } from '../../../pathoplexusExplorer/dataLayer/hooks/useMenus.ts';
import { CATALOG } from '../../../pathoplexusExplorer/domain/catalog.ts';
import { parsePlace, placeKey, placeLabel, WORLD } from '../../../pathoplexusExplorer/domain/geography.ts';
import type { ReportKind } from '../../../pathoplexusExplorer/domain/reports.ts';
import { formatCount } from '../../../pathoplexusExplorer/domain/statistics.ts';
import {
    ALL,
    isPathogenNode,
    parseSubject,
    subjectKey,
    withLevel,
} from '../../../pathoplexusExplorer/domain/subject.ts';
import { capitalized } from '../../../pathoplexusExplorer/domain/text.ts';
import { isChosenSubject, type ReportParams } from '../../../pathoplexusExplorer/pageState/reportAddress.ts';
import { PeriodControl } from '../ui/PeriodControl.tsx';
import { Picker } from '../ui/Picker.tsx';
import { placeOptions, subjectOptions, subjectValue } from '../ui/subjectOptions.ts';

type ReportBarProps = {
    kind: ReportKind;
    params: ReportParams;
    onChange: (change: Partial<ReportParams>, options?: { replace?: boolean }) => void;
};

export const ReportBar: FC<ReportBarProps> = ({ kind, params, onChange }) => {
    const countries = useCountryMenu(kind === 'location' ? ALL : (params.what ?? ALL), params.period);
    // Only a lineage report has level pickers; a mutation report chooses its reference with the pathogen picker.
    const levels = useLevelMenus(kind === 'lineage' ? params.what : undefined, params.period, params.where);
    const what = params.what;
    const single = isPathogenNode(what) ? what : undefined;
    const subjects = useMemo(() => (kind === 'location' ? [] : subjectOptions(kind)), [kind]);

    return (
        <div className='no-print report-bar border-b border-stone-300 bg-stone-50'>
            <div className='sheet mx-auto flex flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-1.5'>
                {kind !== 'location' && (
                    <Picker
                        label='Pathogen'
                        value={what === undefined ? undefined : subjectValue(what, kind)}
                        placeholder='choose one'
                        options={subjects}
                        onSelect={(value) => {
                            const chosen = value === undefined ? undefined : parseSubject(value, CATALOG);
                            // A mutation query belongs to the pathogen's reference genome.
                            onChange({ what: isChosenSubject(chosen) ? chosen : undefined, query: '' });
                        }}
                    />
                )}

                {single !== undefined &&
                    (levels.data ?? []).map((level, index) => (
                        <Picker
                            key={level.column}
                            label={capitalized(level.label)}
                            value={level.chosen}
                            valueLabel={level.chosen}
                            placeholder={index === 0 ? 'choose one' : 'any'}
                            isLoading={levels.isLoading}
                            options={level.values.map((entry) => ({
                                value: entry.value,
                                label: entry.label,
                                note: formatCount(entry.n),
                            }))}
                            onSelect={(value) => onChange({ what: withLevel(single, level.column, value) })}
                        />
                    ))}

                {kind === 'mutations' && (
                    <MutationBox
                        // A draft belongs to the pathogen's reference genome.
                        key={single === undefined ? '' : subjectKey(single)}
                        query={params.query}
                        what={single}
                        where={params.where}
                        period={params.period}
                        onChange={(query) => onChange({ query })}
                    />
                )}

                <Picker
                    label='Place'
                    value={params.where.level === 'world' ? undefined : placeKey(params.where)}
                    valueLabel={placeLabel(params.where)}
                    placeholder='Worldwide'
                    isLoading={countries.isLoading}
                    options={placeOptions(countries.data ?? [], params.where)}
                    onSelect={(value) => onChange({ where: parsePlace(value) ?? WORLD })}
                />

                <PeriodControl period={params.period} onChange={(period) => onChange({ period })} />
            </div>
        </div>
    );
};
