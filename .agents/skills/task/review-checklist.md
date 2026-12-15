# Review checklist

Review `git diff origin/main...HEAD` (and `git log origin/main..HEAD`) against the issue. Report
each finding as **blocker**, **should-fix** or **nit**, with `file:line` and one sentence on what
is wrong and why. Report "no findings" for a section only after checking it.

**Scope:** hand-written code and tests. Skip `messages/en.json`, `pnpm-lock.yaml` and the
generated shadcn files in `apps/web/src/components/ui/` (and the generated agent files) unless the
diff changes behaviour there. Don't check what CI `verify` already enforces mechanically:
formatting and lint (Biome), architecture boundaries (`pnpm lint:arch`), types (`pnpm typecheck`),
generated agent files in sync (`pnpm agents:check`) and hard-coded colours
(`apps/web/test/hard-coded-values.test.ts`).

## Correctness

- Does the change do what the issue's acceptance criteria say, and nothing unrelated?
- Error paths, empty inputs, `null`/`undefined`, off-by-one, time zones, repeated actions.
- Contract changes update every fixture, data function, screen and test that uses them.
- Money stays an integer in poisha until it is displayed.

## Scope (`README.md` → MVP)

- Only MVP features: Bangladesh, English, Meta only, images and posts, chat on the website, Instagram, Messenger and WhatsApp, BDT.
  Anything else is at most a disabled control labelled "Coming later".
- No product decision was guessed; open questions are asked in the issue.

## Security and data

- No secrets, tokens, `.env` content or real personal or client data in code, fixtures, tests or
  docs. Mock data is fictional.
- No network calls: no `fetch` to an external host, no real API, LLM or Meta endpoint.
- Output is rendered by React (no `dangerouslySetInnerHTML` with fixture or user text).

## Architecture (root `AGENTS.md`)

- Data functions are `async` and return `@alias/contracts` types; every entity has a schema.
  (The `src/mocks/` and `packages/contracts` import rules are `pnpm lint:arch`'s job.)
- Server Components by default; `'use client'` only where interaction needs it.
- Simulated AI uses the shared delay helper and is deterministic.

## UI (once the design system exists)

- Design tokens only: no hard-coded sizes or shadows in screens (colour literals and arbitrary
  size and shadow utilities are caught by a test). Light and dark themes both work.
- Every user-facing string comes from `messages/en.json`; layouts leave room for longer text.
- Every interactive element is keyboard-reachable, has an accessible name and a visible focus
  state; text contrast meets WCAG 2.2 AA. Client screens work at 375px wide.
- Loading, empty, error and retry states exist where data loads.

## Tests

- New or changed behaviour has tests; new or changed suites use **happy paths**, **edge cases**,
  **error cases** sections, in that order.
- Fixtures are validated against their schemas; tests run with simulated delays off.

## Docs and workflow

- Every changed folder's `AGENTS.md` still describes what the code does.
- Edits to agent instructions are in `AGENTS.md` / `.agents/`, not in the generated files.
- Commits and the PR carry no AI attribution; the PR description says what changed and why.
