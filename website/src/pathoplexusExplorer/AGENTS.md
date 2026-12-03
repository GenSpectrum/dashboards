# Pathoplexus Explorer

The Explorer provides printable reports and a matrix for Pathoplexus sequence entries. The reports are laid out for printing; the matrix is made for the screen. The browser queries RhyDB directly. The endpoint is configured in `dashboards.pathoplexusExplorer.rhydbUrl`.

## Code structure

```
pathoplexusExplorer/
  pageState/    report and matrix state, kept in the URL search params
  dataLayer/    RhyDB access:
    transport/  HTTP client and the RhyQL expression and relation builders
    queries/    the queries, by topic, with the readers of their rows
    filters/    the RhyQL filters built from a report's scope or the matrix's selection
    analyses/   the report and matrix figures computed from query rows
    hooks/      React Query hooks that send the queries and combine their results
  domain/       subjects, places, periods, lineages, variants and the other notions that reports and filters are built from
  mappingData/  static tables that the domain rules use
  test/         fixtures for the specs
```

Components are in `../components/pathoplexusExplorer/`, and the Astro pages in `../pages/pathoplexus-explorer/` take the place of routes. Each page renders its content inside a `ConnectionProvider` (`dataLayer/hooks/connection.tsx`), which gives the hooks the RhyDB instance and the query client of the RhyDB queries. Imports only go downwards: components → `pageState/` → `dataLayer/` → `domain/` + `mappingData/`, and within `dataLayer/` hooks → analyses → filters → queries → transport, where `transport/` imports nothing else of the Explorer. ESLint enforces it (`import/no-restricted-paths`). Group and aggregate in RhyDB before rendering the results.

Report panels, Matrix filters, and accession downloads share one RhyDB snapshot per page. Each response identifies its snapshot with the `data-version` header. A change discards the page’s query cache and reruns the active queries. The page also checks the version on returning to a tab and once a minute while visible.

See [data interpretation](../../../docs/pathoplexus-explorer-domain-decisions.md) for the rules used to count and compare sequences. Keep grouping and filtering consistent when changing a classification.

_The Explorer's code has the same layers as the [W-ASAP dashboard](https://github.com/GenSpectrum/wasap-dashboard), and its RhyDB transport is kept close to W-ASAP's `src/dataLayer/transport/`._

## Mutation queries

The mutation query works like CoV-Spectrum's basic search, with LAPIS notation: one or more mutations, all of which a sequence must have. Examples include `C466T` for a nucleotide change, `L:C1234T` for a change on segment L, `F:K68N` for an amino acid change, `466` for any change at a position, and `ins_1234:ACG` for an insertion. The grammar is in `domain/variant.ts`.
