---
trigger: glob
globs: "apps/web/**"
description: "Next.js web app conventions."
---

# Web app conventions

- **Real API, no external calls.** Screens call the same-origin Hono API, mounted at
  `src/app/api/[...path]/route.ts`, through the clients in `src/lib/<area>-api.ts`. Never call
  external LLM or Meta endpoints or `fetch` external hosts. `pnpm lint:arch` allows `@alias/api` only
  in `src/app/api/**` and rejects server libraries and Node's file, process and network built-ins
  everywhere else in `apps/web/src`.
- **No demo data in the app:** no fixtures, mock layer or browser-only store. `pnpm lint:arch` rejects
  any import from, and any file in, a `mocks` or `fixtures` folder or `src/lib/data`. Import app code
  through the `@/` alias (`@/lib/briefs-api`).
- Shared types come only from `@alias/contracts` (`z.infer` of a schema). Money is an integer in
  poisha; format it only for display (`formatBdt`).
- Server Components by default; add `'use client'` only where interaction needs it.
- Simulated AI and publishing run on the server. Show loading, empty, error and retry states.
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
