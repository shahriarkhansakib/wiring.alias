# AGENTS.md: apps/web

The Next.js 16 app (App Router, `src/` folder, React 19, TypeScript strict). Read the root
`AGENTS.md` first; this file adds the rules for the web app.

## What it does

Today: one placeholder page at `/` ("Alias prototype") and Next's default 404 page. No styling
system yet, just a few lines of plain CSS in `src/app/globals.css`.

Planned (later issues): the landing page, the client area (mobile-first) and the admin panel
(desktop-first), in route groups under `src/app`; design-system components in `src/components`;
the data-access layer in `src/lib/data`; typed fixtures in `src/mocks`; every string in
`messages/en.json`; light and dark themes from the same tokens.

## How it works

- `src/app/layout.tsx` is the root layout (`<html lang="en">`); `src/app/page.tsx` is `/`.
- Import app code through the `@/` alias (`@/lib/data/briefs` means `src/lib/data/briefs`), set in
  `tsconfig.json`.
- `@alias/contracts` is a workspace dependency. It is compiled to `dist/` by its own `build`, which
  Turborepo runs before `dev`, `build` and `typecheck` here (`dependsOn: ["^build"]`), so Next
  imports plain JavaScript and needs no `transpilePackages`. While `pnpm dev` runs, a change in
  `packages/contracts` needs `pnpm --filter @alias/contracts build` (or a restart of `pnpm dev`).
- `pnpm --filter @alias/web typecheck` runs `next typegen` (route types) and then `tsc`.

## Rules

- No backend and no network calls. All data goes through `src/lib/data`; nothing else in `src/`
  imports `src/mocks` (fixtures in `src/mocks` may import each other). `pnpm lint:arch` enforces
  this, and also rejects server libraries anywhere in `apps/web` and Node's file, process and
  network built-ins in `src/`. Config files (`next.config.ts`, `playwright.config.ts`) may use
  Node.
- Server Components by default; `'use client'` only where interaction needs it.
- Every interactive element is keyboard-reachable, has an accessible name and a visible focus
  state. Layouts leave room for longer text (Bangla later).
- Until next-intl and the design tokens exist, do not add a translation library, a CSS framework or
  hard-coded design values of your own.

## Tests

Playwright smoke tests live in `e2e/` (`smoke.spec.ts`), in happy / edge / error sections.
`pnpm test:e2e` builds the app (through Turborepo) and runs them against `next start` on port 3100,
so they do not clash with `pnpm dev` on 3000. Install the browser once with
`pnpm --filter @alias/web exec playwright install chromium`.

## Why

A production build in the smoke tests catches what `next dev` hides (static rendering, build-time
type errors). Port 3100 and starting Next directly (not through `pnpm exec`) follow the main Alias
repo, where `pnpm exec` left an orphaned server that hung CI.
