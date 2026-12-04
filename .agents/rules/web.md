---
trigger: glob
globs: "apps/web/**"
description: "Next.js web app conventions for the frontend-only prototype."
---

# Web app conventions

- **No backend and no network.** Never call a real API, LLM or Meta endpoint; no `fetch` to an
  external host. `pnpm lint:arch` rejects server libraries anywhere in `apps/web` and Node's file,
  process and network built-ins in `apps/web/src`.
- **All data goes through the data-access layer** (`src/lib/data/<entity>.ts`): `async` functions
  that return `@alias/contracts` types. Components and pages never import `src/mocks/`;
  `pnpm lint:arch` enforces it. Import app code through the `@/` alias (`@/lib/data/briefs`).
- Shared types come only from `@alias/contracts` (`z.infer` of a schema). Money is an integer in
  poisha; format it only for display (`formatBdt`).
- Server Components by default; add `'use client'` only where interaction needs it.
- Simulated AI (chat replies, "generating…", publishing, metrics) is scripted and deterministic,
  with one shared delay helper that tests can turn off. Show loading, empty, error and retry
  states anyway.
- Planned, not there yet: next-intl with `messages/en.json` and the design-system tokens. Until
  they exist, do not add a translation library or hard-coded colours, sizes or shadows of your
  own. Leave room for longer text (Bangla later): no fixed widths sized to English labels.
- Accessibility: every interactive element is keyboard-reachable, has an accessible name and a
  visible focus state; text contrast meets WCAG 2.2 AA. The client area is mobile-first, the
  admin panel desktop-first.
