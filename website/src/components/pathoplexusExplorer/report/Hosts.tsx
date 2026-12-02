import type { FC } from 'react';

import { frequencyColumns, Table } from './Layout.tsx';
import { hostGroupCounts, type HostGroupCount } from '../../../pathoplexusExplorer/dataLayer/analyses/metadata.ts';
import type { Loadable } from '../../../pathoplexusExplorer/dataLayer/hooks/queryResult.ts';
import type { RhydbRow } from '../../../pathoplexusExplorer/dataLayer/transport/row.ts';
import { HOST_GROUP, HOST_GROUP_LABELS, type HostGroup } from '../../../pathoplexusExplorer/domain/hosts.ts';
import { formatCount, sumOf } from '../../../pathoplexusExplorer/domain/statistics.ts';
import { Async } from '../ui/States.tsx';

type HostsProps = { rows: Loadable<RhydbRow[]> };

const NAMED_HOSTS = 3;

const NAMED_GROUPS: readonly HostGroup[] = [HOST_GROUP.vector, HOST_GROUP.animal];

function hostLabel({ group, names }: HostGroupCount): string {
    const label = HOST_GROUP_LABELS[group];
    if (!NAMED_GROUPS.includes(group) || names.length === 0) {
        return label;
    }
    const top = names.slice(0, NAMED_HOSTS).map(({ name, n }) => `${name} (${formatCount(n)})`);
    return `${label} (${top.join(', ')}${names.length > top.length ? ', \u2026' : ''})`;
}

export const Hosts: FC<HostsProps> = ({ rows }) => {
    return (
        <Async state={rows} height='h-24'>
            {(data) => {
                const groups = hostGroupCounts(data);
                return (
                    <Table
                        columns={[
                            { header: 'Host', cell: hostLabel },
                            ...frequencyColumns<HostGroupCount>(sumOf(groups, (group) => group.n)),
                        ]}
                        rows={groups}
                        keyOf={(row) => row.group}
                    />
                );
            }}
        </Async>
    );
};
