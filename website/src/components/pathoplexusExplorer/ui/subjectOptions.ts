import type { Option } from './Picker.tsx';
import { CATALOG } from '../../../pathoplexusExplorer/domain/catalog.ts';
import { CONTINENTS, placeKey, SUBREGION_NAMES, type Place } from '../../../pathoplexusExplorer/domain/geography.ts';
import type { ReportKind } from '../../../pathoplexusExplorer/domain/reports.ts';
import { formatCount } from '../../../pathoplexusExplorer/domain/statistics.ts';
import {
    isMenuSubtype,
    keepSteps,
    subjectKey,
    withStep,
    type PathogenNode,
    type Subject,
} from '../../../pathoplexusExplorer/domain/subject.ts';

export function placeOptions(
    countries: readonly { value: string; label: string; n?: number }[],
    current?: Place,
): Option[] {
    return [
        ...(current?.level === 'admin1'
            ? [
                  {
                      value: placeKey(current),
                      label: `${current.admin1}, ${current.country}`,
                      group: 'Chosen',
                  },
              ]
            : []),
        ...CONTINENTS.map((continent) => ({
            value: placeKey({ level: 'continent', continent }),
            label: continent,
            group: 'Continent',
        })),
        ...SUBREGION_NAMES.map((subregion) => ({
            value: placeKey({ level: 'subregion', subregion }),
            label: subregion,
            group: 'UN region',
        })),
        ...countries.map((country) => ({
            value: placeKey({ level: 'country', country: country.value }),
            label: country.label,
            note: country.n === undefined ? undefined : formatCount(country.n),
            group: 'Country',
        })),
    ];
}

/** The report kinds with a pathogen picker. */
type PickedKind = Exclude<ReportKind, 'location'>;

/**
 * The subjects that a report's pathogen picker offers. A virus report offers the groups, the families, the pathogens
 * and the subtypes reported like pathogens; a lineage report the pathogens with a classification; a mutation report
 * the subjects with one reference genome each, so a pathogen with one per subtype is offered by its subtypes.
 */
export function subjectOptions(kind: PickedKind): Option[] {
    const wholeGroups = kind === 'virus';
    const options: Option[] = [];
    for (const group of CATALOG.groups) {
        const heading = group.label;
        const grouped = group.members.length > 1;
        if (grouped && wholeGroups) {
            options.push({
                value: subjectKey({ kind: 'group', group }),
                label: `All ${heading.toLowerCase()}`,
                group: heading,
            });
        }
        const indent = grouped && wholeGroups ? 1 : 0;
        for (const member of group.members) {
            if (member.kind !== 'family') {
                options.push(...pathogenOptions({ kind: 'pathogen', pathogen: member, group }, indent, kind));
                continue;
            }
            if (wholeGroups) {
                options.push({
                    value: subjectKey({ kind: 'family', family: member, group }),
                    label: `All ${member.label}`,
                    group: heading,
                    depth: indent,
                });
            }
            for (const pathogen of member.pathogens) {
                options.push(
                    ...pathogenOptions(
                        { kind: 'pathogen', pathogen, family: member, group },
                        wholeGroups ? indent + 1 : indent,
                        kind,
                    ),
                );
            }
        }
    }
    return options;
}

function pathogenOptions(node: PathogenNode & { kind: 'pathogen' }, depth: number, kind: PickedKind): Option[] {
    const heading = node.group.label;
    const option = { value: subjectKey(node), label: node.pathogen.label, group: heading, depth };
    const subtypes = (indent: number) =>
        node.pathogen.menuSubtypes.map((step) => ({
            value: subjectKey(withStep(node, step)),
            label: step.value,
            group: heading,
            depth: indent,
        }));
    switch (kind) {
        case 'virus':
            return [option, ...subtypes(depth + 1)];
        case 'lineage':
            return node.pathogen.levels.length === 0 ? [] : [option];
        case 'mutations':
            return node.pathogen.referenceColumn === undefined ? [option] : subtypes(depth);
    }
}

/** The option of a report's pathogen picker that a subject is chosen by. */
export function subjectValue(node: Subject, kind: PickedKind): string | undefined {
    if (node.kind === 'all') {
        return undefined;
    }
    return subjectKey(kind !== 'lineage' && isMenuSubtype(node) ? node : keepSteps(node, () => false));
}
