import { useEffect, useMemo, useRef, type FC } from 'react';

import { CrossTable } from './CrossTable.tsx';
import { DownloadTable } from './DownloadTable.tsx';
import { FilterRail } from './FilterRail.tsx';
import { MatrixBar } from './MatrixBar.tsx';
import { Timeline } from './Timeline.tsx';
import { crossTabOf, showsSortColumn } from '../../../pathoplexusExplorer/dataLayer/analyses/crossTab.ts';
import {
    matrixScope,
    PATHOGEN_TABLES,
    type Constraints,
} from '../../../pathoplexusExplorer/dataLayer/filters/selection.ts';
import { ConnectionProvider, useFirstSnapshot } from '../../../pathoplexusExplorer/dataLayer/hooks/connection.tsx';
import {
    matrixAccessionListQuery,
    useCrossRows,
    useFilters,
    useTimelineRows,
    useValuesLookup,
} from '../../../pathoplexusExplorer/dataLayer/hooks/useMatrix.ts';
import { chosenAxes } from '../../../pathoplexusExplorer/pageState/matrixAddress.ts';
import {
    formatConstraints,
    hasUnrecordedChoice,
    withDimensionCleared,
    withDimensionInverted,
    withChoicesKept,
    withValueToggled,
} from '../../../pathoplexusExplorer/pageState/matrixSelection.ts';
import { useMatrixParams } from '../../../pathoplexusExplorer/pageState/useMatrixParams.ts';
import { DownloadAccessions } from '../ui/DownloadAccessions.tsx';
import { Async, ErrorMessage } from '../ui/States.tsx';
import { useLastDefined } from '../ui/useLastDefined.ts';
import { useMissingPage } from '../ui/useMissingPage.ts';

type MatrixPageProps = {
    rhydbUrl: string;
};

export const MatrixPage: FC<MatrixPageProps> = ({ rhydbUrl }) => {
    return (
        <ConnectionProvider url={rhydbUrl}>
            <Matrix />
        </ConnectionProvider>
    );
};

const Matrix: FC = () => {
    const { params, update, canonicalSearch } = useMatrixParams();
    const { selection } = params;
    const { country, pathogen, dimensions } = useMemo(() => matrixScope(selection.dimensions), [selection.dimensions]);
    const valuesLookup = useValuesLookup(
        pathogen,
        country,
        selection.dimensions.year !== undefined,
        selection.dimensions.group !== undefined,
    );
    const lookup = valuesLookup.data;
    // An opened address that names a value that the data does not record does not exist. Within the page, such a
    // selection shows that it matches nothing. A page remounted for a newer snapshot was opened before.
    const firstSnapshot = useFirstSnapshot();
    const openedWith = useRef(firstSnapshot ? formatConstraints(selection.dimensions) : undefined);
    const openedSearch = useRef(firstSnapshot ? canonicalSearch : undefined);
    const opened = formatConstraints(selection.dimensions) === openedWith.current;
    const nonexistent = opened && lookup !== undefined && hasUnrecordedChoice(selection.dimensions, dimensions, lookup);

    const inputs = useMemo(
        () => ({ selection, dimensions, tables: PATHOGEN_TABLES, lookup }),
        [selection, dimensions, lookup],
    );
    const filters = useFilters(inputs);
    // Use overlapping groups as filters only, since they would double-count entries on an axis.
    const axes = useMemo(() => dimensions.filter((dimension) => dimension.axis !== false), [dimensions]);
    // Replace an axis that a changed selection no longer offers with the default layout.
    const { rowDimension, columnDimension } = chosenAxes(axes, params.rows, params.columns);
    const cross = useCrossRows({ ...inputs, rowDimension, columnDimension });
    const timeline = useTimelineRows(inputs);
    const timelineError = valuesLookup.error ?? timeline.error;
    const accessions = useMemo(() => matrixAccessionListQuery(inputs), [inputs]);

    const table = useMemo(
        () =>
            cross.data === undefined
                ? undefined
                : crossTabOf({
                      rows: cross.data,
                      rowDimension,
                      columnDimension,
                      shownRows: params.shownRows,
                      shownColumns: params.shownColumns,
                      sort: params.sort,
                  }),
        [cross.data, rowDimension, columnDimension, params.shownRows, params.shownColumns, params.sort],
    );
    // While new counts load, the filters, the table and the timeline keep showing the previous ones, dimmed.
    const shownFilters = useLastDefined(filters.data);
    const shownTable = useLastDefined(
        useMemo(
            () => (table === undefined ? undefined : { table, rowDimension, columnDimension }),
            [table, rowDimension, columnDimension],
        ),
    );
    const shownTimeline = useLastDefined(timeline.data);

    /** A sort on a column that the table no longer shows is dropped, and an opened address with one does not exist. */
    const staleSort = table !== undefined && params.sort !== undefined && !showsSortColumn(table, params.sort);
    const missing = nonexistent || (staleSort && canonicalSearch === openedSearch.current);

    useMissingPage(missing);

    /** Canonicalize the URL without adding browser history. */
    useEffect(() => {
        if (missing) {
            return;
        }
        if (params.rows !== rowDimension.id || params.columns !== columnDimension.id) {
            update({ rows: rowDimension.id, columns: columnDimension.id }, { replace: true });
        } else if (staleSort) {
            update({ sort: undefined }, { replace: true });
        } else if (window.location.search.replace(/^\?/, '') !== canonicalSearch) {
            update({}, { replace: true });
        }
    }, [missing, staleSort, canonicalSearch, update, params.rows, params.columns, rowDimension, columnDimension]);

    if (missing) {
        return null;
    }
    const changeSelection = (next: Constraints) =>
        update({
            selection: { ...selection, dimensions: withChoicesKept(selection.dimensions, next) },
        });
    const filtersError = filters.error ?? valuesLookup.error;
    // The dimmed filters are the previous selection's, whose values a click would not apply to; after a failure, they
    // can still be undone.
    const changeFilters = (next: Constraints) => {
        if (filters.data !== undefined || filtersError !== null) {
            changeSelection(next);
        }
    };

    return (
        <div className='flex flex-col'>
            <MatrixBar
                dimensions={dimensions}
                axes={axes}
                rowDimension={rowDimension}
                columnDimension={columnDimension}
                measure={params.measure}
                shownRows={params.shownRows}
                shownColumns={params.shownColumns}
                total={table?.total}
                selection={selection}
                lookup={lookup}
                download={
                    <>
                        <DownloadTable
                            rows={cross.data ?? []}
                            rowDimension={rowDimension}
                            columnDimension={columnDimension}
                            measure={params.measure}
                        />
                        <DownloadAccessions query={accessions} />
                    </>
                }
                onChange={update}
                onClearAll={() => update({ selection: { dimensions: {}, period: {} } })}
                onClearDimension={(dimension) => changeSelection(withDimensionCleared(selection.dimensions, dimension))}
                onClearPeriod={() => update({ selection: { ...selection, period: {} } })}
            />
            <div className='flex min-h-0 flex-1 flex-col lg:flex-row'>
                <FilterRail
                    filters={shownFilters ?? []}
                    constraints={selection.dimensions}
                    lookup={lookup}
                    isLoading={filters.data === undefined}
                    error={filtersError}
                    onToggle={(dimension, value) =>
                        changeFilters(withValueToggled(selection.dimensions, dimension, value))
                    }
                    onClear={(dimension) => changeFilters(withDimensionCleared(selection.dimensions, dimension))}
                    onInvert={(dimension) => changeFilters(withDimensionInverted(selection.dimensions, dimension))}
                />
                <div className='flex min-w-0 flex-1 flex-col gap-4 p-4'>
                    <section className='flex flex-col gap-2'>
                        <Async state={{ data: shownTable, error: valuesLookup.error ?? cross.error }}>
                            {(shown) => (
                                <div className={table === undefined ? 'opacity-50' : undefined}>
                                    <CrossTable
                                        table={shown.table}
                                        rowDimension={shown.rowDimension}
                                        columnDimension={shown.columnDimension}
                                        measure={params.measure}
                                        sort={params.sort}
                                        onSort={(sort) => {
                                            // The dimmed table is the previous one, which a sort would not apply to.
                                            if (table !== undefined) {
                                                update({ sort });
                                            }
                                        }}
                                    />
                                </div>
                            )}
                        </Async>
                    </section>

                    <section className='flex flex-col gap-2 border-t border-stone-200 pt-3'>
                        {timelineError !== null ? (
                            <ErrorMessage error={timelineError} />
                        ) : (
                            <Timeline
                                rows={shownTimeline ?? []}
                                period={selection.period}
                                isLoading={timeline.data === undefined}
                                onPeriod={(period, replace) =>
                                    update({ selection: { ...selection, period } }, { replace })
                                }
                            />
                        )}
                    </section>
                </div>
            </div>
        </div>
    );
};
