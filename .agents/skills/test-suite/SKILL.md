---
name: test-suite
description: Write or extend Vitest tests (schemas, API use cases and clients, scripts) and Playwright specs organised into happy paths, edge cases and error cases. Use whenever adding or changing a schema, an endpoint, a screen in the journey or a repo script.
---

# Test suite

## Where tests go

- **Schemas and pure functions** (`packages/contracts`): `src/<name>.test.ts` next to the file,
  run by `pnpm test:unit`. Example: `packages/contracts/src/money.test.ts`.
- **API use cases** (`apps/api/src/modules/<module>/application/`): `use-cases.unit.test.ts` with fake
  repositories. **Routes against PostgreSQL:** `apps/api/src/test/<area>.integration.test.ts`, run by
  `pnpm test:integration`.
- **API clients** (`apps/web/src/lib/`): `<area>-api.test.ts` next to the file, with a fake `fetch`.
  Assert errors on their `status` and `code`.
- **The journey** (Playwright): `apps/web/e2e/<area>.spec.ts`, run by `pnpm test:e2e` against a
  production build. Smoke tests only: a few stable checks that the main path still works.
- **Repo scripts**: `scripts/<name>.test.mjs`, run by `pnpm test:scripts` (Vitest globals).

## Shape of every new or changed suite

```ts
import { describe, expect, it } from 'vitest';

describe('<unit under test>', () => {
  describe('happy paths', () => {
    // the intended use, one test per distinct successful outcome
  });
  describe('edge cases', () => {
    // empty lists, limits, long and Unicode or Bangla text, duplicates, repeated actions
  });
  describe('error cases', () => {
    // invalid input, missing records, invalid transitions, unknown routes
  });
});
```

Playwright uses the same three sections with `test.describe('happy paths')` and so on.

## Catalogue

Edge cases to consider:

- empty lists and empty strings; one item; many items
- limits: zero, the largest allowed value, the longest text
- long, Unicode and Bangla text (`বাংলা`), emoji
- duplicates, and the same action done twice (approve, then approve again)
- the 375px mobile width for client screens

Error cases to consider:

- invalid input rejected by the schema (wrong type, negative money, fractions of a poisha)
- a missing record (an unknown id gives 404)
- an invalid transition (approving something already approved, the client approving before staff)
- an unknown route (404)

## Checklist

- Assert behaviour: returned data, the visible text and roles a user sees; not internals.
- Prefer `getByRole` and accessible names in Playwright; they also prove accessibility.
- No real network, no real dates where they matter (pass the date in), no random data without a
  fixed seed.
- Test names read as sentences: `it('rejects a fraction of a poisha')`.
- Run the suite you changed (`pnpm test:unit`, `pnpm test:scripts`, or for Playwright only the
  specs you added or changed: `pnpm build`, then
  `pnpm --filter @alias/web exec playwright test e2e/<file>.spec.ts --reporter=line`) and report
  the real result. CI runs every spec.
