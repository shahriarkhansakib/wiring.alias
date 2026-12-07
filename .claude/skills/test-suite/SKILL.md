---
name: test-suite
description: Write or extend Vitest tests (schemas, data-access functions, scripts) and Playwright specs organised into happy paths, edge cases and error cases. Use whenever adding or changing a schema, a data function, a screen in the journey or a repo script.
---

# Test suite

## Where tests go

- **Schemas and pure functions** (`packages/contracts`): `src/<name>.test.ts` next to the file,
  run by `pnpm test:unit`. Example: `packages/contracts/src/money.test.ts`.
- **Data-access functions** (`apps/web/src/lib/data/`): `<entity>.test.ts` next to the file.
  Call the public `async` functions. Start each test from a checkpoint with
  `startAt(checkpoint, email)` from `test-support.ts` (a fresh in-memory `localStorage`, signed in
  as that persona). Delays are already off (`test/setup.ts`). Assert errors on their `code`:
  `await expect(action()).rejects.toMatchObject({ code: 'forbidden' })`.
- **Fixtures and checkpoints** (`apps/web/src/mocks/`): `src/lib/data/checkpoints.test.ts` parses
  `start` and every checkpoint with `DemoStateSchema` and checks each against the screen map.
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
- a missing record (`getBrief('missing')`)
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
