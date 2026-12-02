import type { MutationAnnotations } from '@genspectrum/dashboard-components/util';
import { type FC, useMemo } from 'react';

import { GenericAnalyseSingleVariantDataDisplay } from './GenericAnalyseSingleVariantDataDisplay';
import { type OrganismsConfig } from '../../../config';
import { SingleVariantOrganismPageLayout } from '../../../layouts/OrganismPage/SingleVariantOrganismPageLayout.tsx';
import { Organisms } from '../../../types/Organism';
import { hasOnlyUndefinedValues } from '../../../util/hasOnlyUndefinedValues';
import { toDisplayName } from '../../../views/pageStateHandlers/PageStateHandler';
import { usePageState } from '../../../views/pageStateHandlers/usePageState.ts';
import { type OrganismViewKey, type OrganismWithViewKey, Routing } from '../../../views/routing';
import { singleVariantViewKey } from '../../../views/viewKeys';
import { SingleVariantPageStateSelector } from '../../pageStateSelectors/SingleVariantPageStateSelector';
import { sanitizeForFilename } from '../compareSideBySide/toDownloadLink';

export type GenericAnalyseSingleVariantReactPageProps = {
    organism: Exclude<OrganismWithViewKey<typeof singleVariantViewKey>, typeof Organisms.covid>;
    organismsConfig: OrganismsConfig;
    isStaging: boolean;
    mutationAnnotations?: MutationAnnotations;
};

export const GenericAnalyseSingleVariantReactPage: FC<GenericAnalyseSingleVariantReactPageProps> = ({
    organism,
    organismsConfig,
    isStaging,
    mutationAnnotations,
}) => {
    const organismViewKey = `${organism}.${singleVariantViewKey}` satisfies OrganismViewKey;
    const view = useMemo(
        () => new Routing(organismsConfig).getOrganismView(organismViewKey),
        [organismsConfig, organismViewKey],
    );

    const { pageState, setPageState } = usePageState(view.pageStateHandler);

    const variantLapisFilter = view.pageStateHandler.toLapisFilter(pageState);

    const noVariantSelected = hasOnlyUndefinedValues(pageState.variantFilter);

    const displayName = toDisplayName(pageState.variantFilter);
    const downloadLinks = noVariantSelected
        ? [
              {
                  label: 'Download all accessions',
                  filter: variantLapisFilter,
                  downloadFileBasename: `${view.organismConstants.organism}_accessions`,
              },
          ]
        : [
              {
                  label: `Download accessions of "${displayName}"`,
                  filter: variantLapisFilter,
                  downloadFileBasename: `${organism}_${sanitizeForFilename(displayName)}_accessions`,
              },
          ];

    return (
        <SingleVariantOrganismPageLayout
            view={view}
            downloadLinks={downloadLinks}
            organismsConfig={organismsConfig}
            mutationAnnotations={mutationAnnotations}
            filters={
                <SingleVariantPageStateSelector
                    view={view}
                    pageState={pageState}
                    setPageState={setPageState}
                    enableAdvancedQueryFilter={isStaging}
                    lapisUrl={organismsConfig[organism].lapis.url}
                />
            }
            dataDisplay={
                <GenericAnalyseSingleVariantDataDisplay view={view} pageState={pageState} setPageState={setPageState} />
            }
        />
    );
};
