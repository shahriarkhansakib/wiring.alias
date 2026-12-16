---
trigger: glob
globs: "apps/web/**"
description: "Next.js web app conventions."
---

# Web app conventions

- **Real B1 API + no external calls.** Auth (`/api/auth/*`), access context
  (`GET /api/v1/access-context`), and platform-admin/staff-invite flows call the same-origin Hono
  API mounted at `src/app/api/[...path]/route.ts`. Never call external LLM or Meta endpoints or
  `fetch` external hosts. `pnpm lint:arch` allows `@alias/api` only in `src/app/api/**` and rejects
  server libraries and Node's file, process and network built-ins everywhere else in `apps/web/src`.
- **Still mocked until B2–B5:** Client organisations and workspace switching, runs/campaigns,
  intake and operator inbox conversations/messages, briefs, budget plans, creative sets and
  creative board, Meta connections, published campaigns/metrics/insights, client facts, and
  knowledge base go through the data-access layer (`src/lib/data/<entity>.ts`): `async` functions
  that return `@alias/contracts` types. Components and pages never import `src/mocks/`;
  `pnpm lint:arch` enforces it. Import app code through the `@/` alias (`@/lib/data/briefs`).
- Shared types come only from `@alias/contracts` (`z.infer` of a schema). Money is an integer in
  poisha; format it only for display (`formatBdt`).
- Server Components by default; add `'use client'` only where interaction needs it.
- Simulated AI (chat replies, "generating…", publishing, metrics) is scripted and deterministic,
  with one shared delay helper that tests can turn off. Show loading, empty, error and retry
  states anyway.
- **Text:** every user-facing string comes from `messages/en.json` through next-intl
  (`getTranslations` in server components, `useTranslations` in client ones); keys are typed.
  Leave room for longer text (Bangla later): no fixed widths sized to English labels.
- **Design:** build from tokens and components only (`docs/design-system.md`). Token values live
  only in `src/styles/tokens.css`; no colour literals or arbitrary `bg-[` / `text-[` / `shadow-[`
  utilities in pages and components (`test/hard-coded-values.test.ts` enforces it). Both themes
  must work; amber marks only the one main action, the selected item and the focus ring.
- Accessibility: every interactive element is keyboard-reachable, has an accessible name and a
  visible focus state; text contrast meets WCAG 2.2 AA. The client area is mobile-first, the
  admin panel desktop-first.
