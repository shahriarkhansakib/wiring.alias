---
trigger: glob
globs: "**/*.test.ts, **/*.spec.ts, apps/web/e2e/**, scripts/**/*.test.mjs"
description: "How tests are structured in this repository."
---

# Testing conventions

- Where tests live:
  - Schema and pure-function tests: `packages/*/src/**/*.test.ts` next to the code (Vitest).
  - API clients and helpers: next to the file in `apps/web/src/lib/` (Vitest).
  - API use cases (unit) and routes against PostgreSQL (integration): `apps/api/src/` (Vitest).
  - Playwright smoke tests of the journey: `apps/web/e2e/*.spec.ts`.
  - Repo scripts: `scripts/*.test.mjs` (`pnpm test:scripts`).
- **New or changed suites** have three top-level sections, in this order: happy paths, edge cases,
  error cases.
  - Vitest: `describe('happy paths')`, `describe('edge cases')`, `describe('error cases')`.
  - Playwright: `test.describe('happy paths')`, `test.describe('edge cases')`,
    `test.describe('error cases')`.
- Happy paths: the intended use. Edge cases: empty lists, limits, long and Unicode or Bangla text,
  duplicates, repeated actions, the 375px mobile width. Error cases: invalid input, missing
  records, invalid transitions (approving something already approved), unknown routes.
- Test data is written in the test or created through the API, never in a shared fixtures folder in
  `apps/web/src`. Never call a real third-party API.
- Assert on behaviour (returned data, what the user sees), not on implementation details. Keep
  the Playwright tests few and stable.
- Use the `test-suite` skill.
