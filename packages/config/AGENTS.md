# AGENTS.md: packages/config

Shared configuration for the workspace (`@alias/config`). Read the root `AGENTS.md` first.

## What it does

- `tsconfig.base.json`: the strict TypeScript settings every package extends (`strict`,
  `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, …). Exported as `@alias/config/tsconfig/base`.
- `tsconfig.node.json`: the base plus the Node.js settings (`NodeNext`, `ES2022`, `node` types).
  Exported as `@alias/config/tsconfig/node`; `apps/api/tsconfig.json` extends it.
- `tsconfig.nextjs.json`: the base plus the Next.js settings (bundler resolution, JSX, the `next`
  plugin). Exported as `@alias/config/tsconfig/nextjs`; `apps/web/tsconfig.json` extends it.
- `eslint-arch.mjs`: the architecture boundary rules run by `pnpm lint:arch` through the root
  `eslint.config.mjs`. Exported as `@alias/config/eslint-arch`.
- `turbo.json`: this package has nothing to build, so its `build` task has no outputs.

## How it works

`eslint-arch.mjs` holds only `no-restricted-imports` rules, plus `no-restricted-syntax` for
`import('…')` and `require('…')` of mock data (Biome does all other linting). Rules match the import
text, not the resolved file:

1. `packages/contracts/src` imports only `zod` and its own files (tests may import `vitest`).
2. Server libraries (`hono`, `drizzle-orm`, `pg`, `better-auth`, `nodemailer`, `pino`, …) may only
   be imported inside `apps/api`; `apps/web` and all other packages cannot import them. `@alias/api`
   may only be imported by `apps/web/src/app/api/**` (to mount the Hono app in Next.js).
   `apps/web/src` also never imports Node's `fs`, `child_process`, `net`, `http` and similar
   built-ins.
3. In `apps/web/src`, only `src/lib/data` (and `src/mocks` itself) may import a path with a `mocks`
   segment: `@/mocks/briefs`, `../mocks/x` and `../../mocks/briefs` all fail elsewhere, in static
   imports, `export … from`, `import('…')` and `require('…')`. A path built from a variable or a
   template string (`` import(`@/mocks/${name}`) ``) cannot be checked statically; reviewers catch
   those.

Tests: `scripts/eslint-arch.test.mjs` (`pnpm test:scripts`) lints small source texts as if they sat
at given paths and checks what passes and what fails.

## Rules

- Change a rule here, not in a package. Add a test for every new or changed rule, in happy / edge /
  error sections.
- Keep ESLint to boundary rules; formatting and general lint rules belong in `biome.json`.

## Why

The data-access rule in the root `AGENTS.md` is what lets the mock data be swapped for a real API
later, so it is enforced from the first commit instead of by review alone. The config is shared so
every package compiles with the same strictness as the main Alias repo, which this was copied from.
