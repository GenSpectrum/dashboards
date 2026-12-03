# Pathoplexus Explorer data interpretation

The reports and matrix use the following rules to count and compare Pathoplexus sequence entries.

## Sequence counts and collection dates

The Explorer counts one row per sequence entry, using its latest version and excluding revocations. A sample may have more than one sequence entry.

Pathoplexus represents collection dates as ranges. An entry belongs to a selected period or a chart interval only if its entire collection date range fits. An entry with no collection date may still have an upper bound taken from its release date. A report with only a start date uses its written date as the upper bound. A filter with only an end date therefore also checks that the lower bound is present. In the matrix, “No collection year” includes entries with a missing bound or a date range spanning calendar years.

Lineage reports give the earliest and latest collection dates as ranges. They omit those dates when a recorded lower bound has no valid upper bound.

## Geography and hosts

Inverting a Matrix filter keeps every sequence outside the selected categories, including sequences with a missing value when the missing category is outside the selection.

The Explorer uses UN M49 for continents and subregions. The Explorer uses current administrative divisions for all collection periods. A former division can contribute to a present-day area when its location identifies a single successor. Reports count a province or state only when the country’s lookup identifies the division. An entry with a city, free-text note, or ambiguous location still contributes to its country's total and accession list. A count of countries includes only places that M49 assigns to a continent, so recorded oceans are not counted as countries. Regional counts include records such as Borneo, Korea, and Yugoslavia when the region is known. Country totals require a location attributable to one country or area. Historical names follow the [INSDC geographic vocabulary](https://www.insdc.org/submitting-standards/geo_loc_name-qualifier-vocabulary/) and [M49 territorial changes](https://unstats.un.org/unsd/methodology/m49/). Filters use the same normalization as the breakdowns, so selecting a displayed area retrieves the entries counted for it.

Known issue: an entry recorded with a country and a division that M49 lists as an area of its own, such as USA and Puerto Rico, France and Reunion, or China and Hong Kong, is counted in the country, not in the area.

Host groups come from the NCBI taxonomy. A host shown as an arthropod is classified by taxonomy. Its role in transmission cannot be inferred from that group. Unclassified hosts and entries without a recorded host are counted separately.

The [mapping data README](../website/src/pathoplexusExplorer/mappingData/README.md) lists the sources and lookup tables.

## Lineages and mutations

A subtype value that only stands for a missing assignment, such as “None” or “unassigned”, counts as unassigned, together with entries that have no value.

Lineage reports include descendants when RhyDB provides a hierarchy for that column. Without a hierarchy, a lineage report uses the exact value. Matrix subtype cells and the lineage table of a mutation report group by the assigned value, so they and a report for the same lineage can have different counts.

Known issue: some mpox lineage names occur in both clade Ib and clade IIb (A, A.1, A.2 and A.3). Where no clade is chosen, the lineage report, the lineage picker and the matrix's lineage dimension count both clades together under one name. The same holds in the matrix for the dengue lineage Outgroup, which occurs in all four serotypes, where no serotype is chosen.

Lineage mutation comparisons use the same place, period, and reference genome on both sides. The comparison group excludes the lineage and its descendants. Dengue requires selecting a serotype before a lineage and for mutation analysis because each serotype has its own reference genome. The cutoffs for highlighting characteristic mutations are chosen for the reports and are shown with the results.

A mutation report is about a mutation in a place and period, not within a lineage. It narrows only to the subtype that selects the reference genome, such as a dengue serotype, so a mutation listed in a lineage report links to a report on the whole pathogen in the same place and period.

A mutation query ignores the reference symbol before the position, as LAPIS does: `A12C` matches every sequence with C at position 12, whatever the reference has there. A sequence without the segment or gene that a mutation names has no symbol there in RhyDB, so a query for `N` or `X` counts fewer sequences than LAPIS, which fills such a sequence with `N` or `X`.

For a query consisting of a single mutation, the proportion uses sequences with a called symbol at that position. Combined queries use the full selection. For a bare position such as `466`, a nucleotide ambiguity code that excludes the reference base, such as W where the reference is C, counts as a change and as covered, as in RhyDB and LAPIS; any other ambiguity code counts toward neither. Insertions in a query filter the sequences, and the position summaries and the genome figure show only its mutations. A result omitted by a minimum frequency filter does not establish that the mutation is absent.

The genome figure places genes using unique, exact matches between reference proteins and translations of the reference genome. A gene without a unique match is left off the figure.

## Accession lists

The accession list covers the entries that the analysis uses, including the sequences used for comparison. When adding a report panel that uses a new group of sequences, make sure that the scope in [`entryScopes.ts`](../website/src/pathoplexusExplorer/domain/entryScopes.ts) still includes it. The matrix accession list covers the full selection, including entries grouped under “Other.”
