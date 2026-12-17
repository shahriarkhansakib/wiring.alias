# AGENTS.md: Alias prototype (`wiring.alias`)

Instructions for every AI coding agent working in this repository (Claude Code, Antigravity,
Cursor, Codex, Copilot, Gemini CLI and others). Humans: this is also the fastest onboarding read.

This file is the **single source of truth** for agent instructions. Tool-specific files
(`CLAUDE.md`, `.claude/rules`, `.claude/skills`) are generated from it and from `.agents/` by
`pnpm agents:sync`; never edit the generated files by hand. See `docs/agents/README.md` for how
each tool finds these files.

## What this repository is

The main repository of Alias, a B2B marketing agency and its AI multi-agent platform. By
[ADR 0002](docs/adr/0002-real-backend.md) it is moving from typed mock data to a real backend
(Hono API, Postgres, Better Auth) in milestones B1 to B5.

**Real today (B1 complete):** the Hono + OpenAPI backend (`apps/api`, mounted in Next.js at
`apps/web/src/app/api/[...path]/route.ts`), PostgreSQL via Drizzle (Docker locally, Neon in the
cloud), Better Auth (sign-up, sign-in, sessions, TOTP 2FA, optional Google OAuth), platform
authorization (`super_admin`, `platform_admin`), audit logs, `bootstrap:admin`, and staff invites.

**Still on typed mock data until B2–B5:** client organisations and workspace switching,
runs/campaigns, intake and operator inbox conversations/messages, briefs, budget plans, creative
sets and creative board, Meta connections, published campaigns/metrics/insights, client facts, and
knowledge base. The AI replies, "generating…", Meta connection, publishing, and metrics stay
simulated (moving to the server in B2–B5). Read `README.md` for the product, the journey and the
MVP scope.

It has three goals, and every decision should serve them:

1. Show the team the finished product as a clickable app.
2. Teach the team a professional workflow, where everyone **understands and owns** their code.
3. Produce UI that can move into the main Alias app later with little rework.

`shahriarkhansakib/alias` is now a reference, not a dependency. Backend code is copied from it into
this repository by issue (ADR 0002); do not import from it and do not try to keep the two in sync.

## Scope rules (read before building anything)

- **Build only the MVP:** Bangladesh, English, **Meta only**, **images and posts only**, chat on
  the website, Instagram, Messenger and WhatsApp, BDT. See the MVP table in `README.md`.
- Anything outside the MVP (Google, TikTok, video and reels, Bangla, other
  countries, GDPR screens, billing) is **not built**. At most it appears as a disabled control with
  a "Coming later" label. Do not design screens for it.
- If an issue seems to need something outside the MVP, stop and ask in the issue.
- **Never guess a product decision.** If the issue, the README and this file don't answer it, ask.

## Product rules the UI must reflect

- **Two kinds of user, one app:** clients (chat, approvals, results, settings) and Alias staff (the
  admin panel).
- **Access model:** platform (Alias staff) → client organisation → brand or ad account. Admins see
  every client; other staff see only the clients assigned to them. One person can belong to
  several client organisations, so the client area has a workspace switcher.
- **Chats:** a client can start chatting without an account; Alias asks for an email when the
  brief is ready. A conversation is handled by a human or the AI. The assigned staff member can
  hand it to the AI, supervise it live, take over at any moment and hand it back.
- **Approvals:** every output (brief, budget plan, creatives) is approved by **staff first, then
  the client**. The client can approve or request changes with a comment. Every revision is a new
  version; old versions stay visible.
- **Meta connection:** the client connects their Meta ad account from settings ("Connect Meta",
  simulated). Staff see the connection status. Alias runs ads on the **client's own** ad account.
- **Pricing** is shown on the landing page with clearly marked placeholder tiers, and never
  enforced.

## Repository map

| Path | What it is |
| --- | --- |
| `apps/api` | Hono + OpenAPI backend (`@alias/api`), Drizzle on Postgres, Better Auth, authz, platform-admin, audit logs, migrations and mandatory seeds. Serves `/api/auth/*`, `/api/v1/*`, and `/api/health`, mounted in `apps/web/src/app/api/[...path]/route.ts`. |
| `apps/web` | Next.js 16 (App Router) app. Every screen of the map, the client and admin shells, `SessionProvider`, `/sign-in`, `/sign-up`, `/invite/[token]`, `/api/[...path]` API mount, the demo toolbar (`Reset demo`, `Skip to results`, `/design`, theme toggle), and the internal style guide at `/design`. |
| `apps/web/src/app` | Routes, in route groups: `(marketing)` (`/`, `/chat`, `/sign-in`), `(client)` (`/app/*`) and `(admin)` (`/admin/*`), plus `/design`, `not-found` and `error`. |
| `apps/web/src/components` | Design-system components (shadcn/ui, in `ui/`), shared UI (theme toggle, header), the shells and access guards (`shell/`) and the demo toolbar (`demo-toolbar/`). |
| `apps/web/src/styles/tokens.css` | Design tokens: the **only** place colours, type, radius, shadows and motion are defined. |
| `apps/web/src/lib/data` | The data-access layer: the **only** code that touches mock data. One browser-only store, the actions, the access rules, the demo checkpoints and `useDemoQuery`. |
| `apps/web/src/mocks` | Typed fixtures and the story script the checkpoints replay. Fictional businesses only. |
| `apps/web/messages/en.json` | Every user-facing string (next-intl, typed keys). |
| `apps/web/e2e` | Playwright smoke tests. |
| `packages/contracts` | Zod v4 schemas and inferred types: real API contracts (`auth`, `access`, `errors`, `pagination`, `health`, `platform`) plus the prototype entity schemas (`DemoState`, `CheckpointId`, money in poisha) still used by B2–B5 areas. |
| `packages/config` | Shared TypeScript presets and the architecture lint rules (`eslint-arch.mjs`). |
| `scripts` | Repo scripts: agent config sync, the agent guard hook, `dev:doctor`, with their tests. |
| `docker-compose.yml` | Local Postgres 18 and Mailpit services for `apps/api` (`pnpm dev:services`). |
| `.env.example` | Environment variable template for local development. Never read or commit `.env*` other than `.env.example`. |
| `docs/adr` | Architecture Decision Records (0001: styling system). |
| `docs/backend-setup.md` | Neon Postgres, pooled vs direct URLs, Vercel env vars per environment, and migrate-on-deploy setup. |
| `docs/design-system.md` | Design principles, tokens, accent rules, and how to add a token or a shadcn component. |
| `docs/agents` | How each AI tool finds its instructions; the guardrails in detail. |
| [`docs/screen-map.md`](docs/screen-map.md) | Every screen, what is on it, and how users move between them; the decisions and the split into skeleton issues A–D. Read it before building a screen. |
| `.agents/` | Canonical agent rules and skills (source of truth). |

Package names use the `@alias/*` scope (`@alias/api`, `@alias/web`, `@alias/contracts`,
`@alias/config`) so that code moved into the main repo keeps its imports.

## Commands

Use **pnpm** only (never npm or yarn). Node ≥ 22.14.

```sh
pnpm install
pnpm dev:doctor          # check Node, pnpm, installed dependencies, git hooks, Docker, Postgres port, web port 3000
pnpm dev:services        # start local Docker Postgres + Mailpit, apply migrations and mandatory seeds
pnpm dev                 # web app + mounted /api/* on http://localhost:3000 (after .env + dev:services)
pnpm build
pnpm check               # Biome format + lint
pnpm format              # Biome format, writes files
pnpm lint:arch           # architecture boundaries (ESLint): data layer, contracts, server packages only in apps/api
pnpm typecheck
pnpm test:unit           # Vitest
pnpm test:integration    # Vitest integration tests (requires local Docker Postgres)
pnpm test:e2e            # Playwright smoke tests (builds the app first)
pnpm test:scripts        # tests for scripts/ (agent sync, guard hook, doctor, lint rules)
pnpm db:check           # verify Drizzle migrations journal and SQL files
pnpm db:generate         # generate Drizzle migrations in apps/api
pnpm db:migrate          # apply migrations and mandatory seeds
pnpm db:migrate:deploy   # run migrations on Vercel production deploys only (uses DATABASE_URL_DIRECT)
pnpm db:reset            # reset local Docker volumes, migrate and seed
pnpm db:reset:schema     # drop/recreate local schemas, migrate and seed
pnpm db:seed:demo        # seed demo data (refuses any database not marked dev or staging)
pnpm db:studio           # open Drizzle Studio
pnpm bootstrap:admin     # create the first super_admin user
pnpm agents:sync         # regenerate tool-specific agent files after editing .agents/ or AGENTS.md
pnpm agents:check        # fail if generated agent files are out of date (CI runs this)
```

Before saying a task is done, run the quick checks for what you changed and report the results
honestly, including failures: `format:check`, `lint:biome`, `lint:arch`, `agents:check`,
`typecheck`, `test:unit`, and only the Playwright specs you added or changed
(`pnpm --filter @alias/web exec playwright test e2e/<file>.spec.ts --reporter=line`, after `pnpm build`). CI `verify` runs the
full suite, including every Playwright spec. Agents don't click through the app in a browser or
take screenshots unless the issue or a reviewer asks; the `pre-pr-check` skill has the details.

## How to work here

1. **Work only from an issue.** Every change starts from a GitHub issue with an **Acceptance
   criteria** section and ends as a draft PR into `main`. No acceptance criteria: ask, don't start.
2. **Plan first, then continue.** Read the issue and **all of its comments**, read the code it
   touches and the nearest `AGENTS.md`, then post a plan as a comment on the issue, at most about
   one page and only what the issue doesn't already say: what you found, files to change, tests
   (happy / edge / error), open questions with your default answers. Then implement with those
   defaults. **Stop and wait** for an answer only when an open question would change product
   behaviour, or the owner asked you to wait. The `task` skill (`/task <n>`) runs this loop.
3. **Read the nearest `AGENTS.md`.** Before editing files in a folder, read the `AGENTS.md` closest
   to it. It overrides this file for that area.
4. **Keep docs true.** If a change alters what a folder does or how, update its `AGENTS.md` in the
   same PR (What it does / How it works / Why). Record significant decisions as an ADR in
   `docs/adr/`.
5. **Never invent.** Don't invent library APIs, config options or package features. Check the
   installed version and its official docs. If unsure, say so.
6. **Small PRs.** One issue, one PR, aimed at under about 400 changed lines of hand-written code.
   Files copied or generated (lockfile, vendored scripts, shadcn components) are listed separately
   in the PR description so reviewers know what to read closely.

## Architecture rules

### Data

- **Real backend (B1):** Auth (`/api/auth/*`), session and access context
  (`GET /api/v1/access-context`), platform admin and staff invites (`/api/v1/platform/*`), and
  `/api/health` go through the mounted Hono API (`apps/api`) backed by PostgreSQL. Never call
  external LLM or Meta endpoints.
- **Still mocked until B2–B5:** Client organisations and workspace switching, runs/campaigns,
  intake and operator inbox conversations/messages, briefs, budget plans, creative sets and
  creative board, Meta connections, published campaigns/metrics/insights, client facts, and
  knowledge base still go through the data-access layer (`apps/web/src/lib/data/<entity>.ts`), for
  example `getBriefs()`, `getBrief(id)`, `approveBrief(id, by)`. Functions are `async` and return
  contract types, so swapping one for a real API call later is a small, local change.
- **Schemas first.** Every entity has a Zod schema in `packages/contracts`; types are inferred
  from it (`z.infer`). `packages/contracts` imports only `zod`.
- **Components and pages never import `src/mocks/` directly.** Only `src/lib/data/` does.
  `pnpm lint:arch` enforces this, that `packages/contracts` imports only `zod`, and that server
  libraries (`hono`, `drizzle-orm`, `pg`, `better-auth`, etc.) stay in `apps/api` (with `@alias/api`
  imported only by `apps/web/src/app/api/**`).
- Fixtures are validated against their schemas in tests.
- Demo state lives in memory and is saved to `localStorage` by the data layer. Wrap storage access
  in `try/catch` and fall back to the fixtures. A **Reset demo** action restores the fixtures.
- **Money** is stored as an integer in the smallest unit (poisha, 1 BDT = 100 poisha) and
  formatted only for display.
- Mock data is **fictional**: invented Bangladeshi businesses, people and numbers. This repo is
  public, so never use real clients, real people's photos, real brands' ads or logos.

### Simulated AI

- Simulations are **deterministic and scripted**: the intake chat uses quick replies plus canned
  answers to free text; "generating…", publishing and metrics are faked with one shared delay
  helper, so tests can turn the delays off.
- Show realistic states anyway: loading, empty, error and retry. The UI should be ready for the
  real thing.

### UI

- **Design system first:** tokens (colour, type, spacing, radius, elevation), then components,
  then screens. Use the tokens; never hard-code colours, sizes or shadows in a screen.
- **Styling:** Tailwind CSS v4 + shadcn/ui ([ADR 0001](docs/adr/0001-styling-system.md)). Read
  `docs/design-system.md` before building UI.
- **Look and feel:** subtle and minimal: calm neutral surfaces, one warm accent colour, thin 1px
  borders, rounded cards, generous whitespace, small confident type. Reference:
  https://syncit-media-player.vercel.app/. The palette is in `apps/web/src/styles/tokens.css`.
- **Themes:** the app has **both light and dark themes**, built from the same design tokens. A
  theme toggle switches them; the default follows the system setting.
- **Layout:** the client area is mobile-first; the admin panel is desktop-first.
- **Text:** every user-facing string comes from `messages/en.json` through next-intl. No
  hard-coded strings in components. English only for now; leave room for longer text later.
- **Accessibility:** every interactive element is keyboard-reachable, has an accessible name and a
  visible focus state. Text contrast meets WCAG 2.2 AA.
- Server Components by default; add `'use client'` only where interaction needs it.

## Testing

Every **new or changed** test suite has three clearly separated sections, in this order:
**happy paths**, then **edge cases**, then **error cases**:

- Vitest: `describe('happy paths')`, `describe('edge cases')`, `describe('error cases')`.
- Playwright: `test.describe('happy paths')`, and so on.

What to test:

- **Data-access functions and schemas** (Vitest): the intended use; edge cases such as empty
  lists, limits, long and Unicode text, duplicates and repeated actions; error cases such as
  missing records, invalid transitions (approving something already approved) and invalid input.
- **The journey** (Playwright): smoke tests that the main path through the app still works. Keep
  them few and stable.
- **Repo scripts** (Vitest, `pnpm test:scripts`): `scripts/*.test.mjs`.
- Assert on behaviour, not implementation details. Tests run with simulated delays turned off.
  The `test-suite` skill has the details.

## Git

Trunk-based: `main` is the only long-lived branch. Every change flows
**issue → branch → plan on the issue → build with tests → draft PR into `main` → CI `verify` →
review → squash merge**. The plan waits for an answer only when an open question would change
product behaviour.

- Branch from an up-to-date `main` (`git switch main && git pull --ff-only`) as
  `<type>/<issue>-<slug>`, for example `feat/12-intake-quick-replies` or `fix/31-brief-version`.
- Conventional commits: `<type>(<scope>): <what>` (`feat(intake): add quick replies`). Types:
  `feat`, `fix`, `chore`, `docs`, `refactor`, `test`. Commit freely on the branch; the PR is
  squash-merged into one commit, titled with the PR title.
- Push the branch and open a **draft** PR into `main` with `Closes #<n>`, filling in the PR
  template. The description says **what changed and why**, and how to test it.
- To bring in new `main` commits, merge `main` into your branch.
- When a git hook fails, stop, fix the cause or ask; never skip it.
- **No AI attribution.** Never add `Co-Authored-By` trailers for an AI, "Generated with …" lines,
  or similar stamps to commits, PR titles or PR descriptions.

### Who merges

Sakib normally reviews and merges. When he is unavailable, the PR's author may squash-merge once CI
`verify` is green and the PR is reviewed. **Agents never merge.**

### Hard rules (agents)

Never merge a PR (including through `gh api`), never approve one, never mark a PR ready for review,
never push to `main`, never force-push (including `+refspec`), never rebase, never
`git reset --hard`, never discard someone's local work (`git restore .`, `git checkout -- .` or
`-f`, `git clean -fd`, `git stash drop` or `clear`, `git switch --discard-changes` or `-f`,
`git branch -D` / `-f` / `-M` / `-C`), never delete remote branches, never skip hooks
(`--no-verify`, `-n`), and never read `.env*` files other than `.env.example`.

Agents never tick **"I can explain every line"** in a PR description: it is the human
reviewer's statement, and only they can make it. Tick only the other boxes you actually met.

Claude Code backs these with `permissions.deny` in `.claude/settings.json` and the
`scripts/agent-guard.mjs` `PreToolUse` hook (details in `docs/agents/README.md`). The same
file turns off AI attribution (`attribution`). They are a best-effort speed bump: a git alias, a
script or a command written another way can get around them. The real enforcement is GitHub's
ruleset on `main`: PR required, CI `verify` must pass, squash only, linear history, no force
push, no deletion.

## Security

- This repository is **public**. Never commit secrets, tokens, real personal data or real client
  data. Real secrets live in Vercel and Neon (and locally in gitignored `.env`); if a task seems to
  need a new secret, document it in `.env.example` and `docs/backend-setup.md` and ask the owner to
  provision it.
- Never read, print or commit any env file other than `.env.example`.
- Never run destructive commands (`rm -rf`, deleting branches, resetting history) without explicit
  approval.

## Skills available (in `.agents/skills/`)

| Skill | Use it to |
| --- | --- |
| `task` | Take an issue from `gh issue view` to a draft PR: plan (continue unless a product question is open), implement, quick checks, review, push |
| `pre-pr-check` | Run the quick CI steps plus the touched Playwright specs, and confirm the branch is safe to push and open as a draft PR |
| `test-suite` | Write or extend Vitest and Playwright tests in happy / edge / error sections |
| `write-adr` | Record an architecture decision in `docs/adr/` |

The `task` skill's review step uses the Claude Code reviewer subagent (`.claude/agents/reviewer.md`)
where available. Other tools (Antigravity, Cursor, Codex) run the same checklist by hand:
`.agents/skills/task/review-checklist.md`.

## The rule that matters most

**You can't merge what you can't explain.** Agents: write code a junior developer can follow, with
names that say what things are, and explain the approach in the plan and the PR. Humans: if you
can't explain a line in your PR, don't merge it.
