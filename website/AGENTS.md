# AGENTS.md — Website (Frontend)

Astro + React frontend (TypeScript). All commands run from `website/`.

---

## Build & Dev Commands

```bash
npm run dev           # Start dev server (http://localhost:4321)
npm run build         # Production build
npm run preview       # Preview production build
```

## Lint & Format

```bash
npm run check         # Run all checks (format + types + astro + lint)
npm run format        # Auto-fix: ESLint + Prettier
```

## Tests

```bash
npm test                          # Run all vitest tests (node + browser)

# Run a single test file:
npm test -- --run src/path/to/file.spec.ts

# Run a single test by name pattern:
npm test -- --run --reporter=verbose -t "test name pattern"

# End-to-end tests (requires running dev server):
npm run e2e                       # All Playwright e2e tests
```

Check `package.json` for more details on available commands.

The npm test scripts generate the ignored MSW worker through the `pretest` hook.
Before invoking Vitest directly, run `npm run pretest`.

**Test file conventions:**

- Unit tests: `*.spec.ts` or `*.spec.tsx` (co-located with source)
- Browser component tests: `*.browser.spec.tsx` (for testing things that involve React)
- E2e tests: `tests/` directory

---

## Pathoplexus Explorer

The Explorer queries RhyDB from the browser. See [the Explorer's AGENTS.md](src/pathoplexusExplorer/AGENTS.md) for its query, report, and matrix conventions.

- Configure the endpoint in `dashboards.pathoplexusExplorer.rhydbUrl` in the environment YAML.
- Build RhyQL queries with the helpers under `src/pathoplexusExplorer/dataLayer/`, and group and aggregate in RhyDB.
- Update the [data interpretation rules](../docs/pathoplexus-explorer-domain-decisions.md) when counting or classification changes.
- Use `npm run test:live -- --run` to check report counts against staging data.

---

## Code Style

Format with prettier. Use eslint to check code style issues.

### ESLint Naming Convention Exceptions

HTTP header names (e.g. `Content-Type`, `Authorization`) must keep their original casing and cannot be camelCased. Suppress the `@typescript-eslint/naming-convention` error with an inline disable comment:

```typescript
// eslint-disable-next-line @typescript-eslint/naming-convention
{ 'Content-Type': 'application/json' }
```

### React Component Definition

Define React components with a named `type` for props and `FC<Props>`:

```typescript
type MyComponentProps = {
    value: string;
    onChange: (value: string) => void;
};

export const MyComponent: FC<MyComponentProps> = ({ value, onChange }) => {
    // ...
};
```

### React & Astro

- Use **Astro** for static/server-rendered pages; use **React** for interactive components.
  Most of the pages are interactive, i.e. we only use Astro for routing. Most of the rendering happens in React.
- Prefer **CSS / Tailwind** over JavaScript for interactivity (modals, dropdowns, etc.).
- No `console.*` calls in production code (`no-console` is an error); use the logger instead.
- No React import needed in JSX files (`react/react-in-jsx-scope` is off).

### Constants / Magic Values

Use typed constant collections instead of raw string literals:

```typescript
export const myConstants = {
    value1: 'value1',
    value2: 'value2',
} as const;
// Usage: myConstants.value1  (not the string 'value1' directly)
```

**String union types must always use this pattern** — never write a bare string union:

```typescript
// ❌ Don't do this
export type MyMode = 'foo' | 'bar';

// ✅ Do this instead
export const MY_MODE = {
    foo: 'foo',
    bar: 'bar',
} as const;
export type MyMode = (typeof MY_MODE)[keyof typeof MY_MODE];
```

This keeps literal types at definition sites so callers get `MY_MODE.foo` (typed as `'foo'`) without needing `as const` at every use site.

### Logging

Server-side only — use `getInstanceLogger`:

```typescript
import { getInstanceLogger } from '../logger.ts';
const logger = getInstanceLogger('my-module');
logger.info('message', { extraContext: 'value' });
```

For client-side logging, use `getClientLogger` instead.

### Error Handling

- API responses are validated with Zod schemas; invalid responses throw typed errors.
- Use `UserFacingError` for errors that should be shown to the user.
- HTTP errors from the backend follow the RFC 9457 `ProblemDetail` format.
