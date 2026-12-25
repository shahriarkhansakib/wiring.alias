# Alias (`wiring.alias`)

The main repository of **Alias**, built with Next.js and a Hono + OpenAPI backend on PostgreSQL
([ADR 0002](docs/adr/0002-real-backend.md)). Every screen reads and writes the real backend. The AI,
the Meta connection and publishing are simulated on the server; staff enter campaign results by hand.

> **Status:** the backend milestones B1 to B5 are complete. There is no demo data in the app: a new
> account starts empty. See [Try the workflow](#try-the-workflow).

## What Alias is

Alias is a B2B marketing agency for businesses that run online ads, plus the AI multi-agent
platform that does the agency's work. A client chats with Alias. Alias turns the chat into a brief,
plans the budget, creates the ads, publishes them on the client's own ad account, measures the
results and uses them to make the next campaign better. A human from Alias's staff can supervise,
take over and approve every step.

## Goals of this repository

1. **To show the whole team the finished product.** Everyone can click through the full journey
   instead of imagining it.
2. **To train the team in a professional workflow.** Issues, milestones, branches, pull requests,
   CI and reviews, the same process as the main Alias repository. Everyone must understand and
   own the code they merge.
3. **To produce reusable UI.** The design system, components and screens should be easy to lift
   into the main app later.

This repository is **independent** of the main Alias repository. It started from the main repo's
folder structure, stack and workflow, and then grows on its own. Nothing is synchronised between
the two.

## MVP scope: build this, not more

| In the MVP (we build it)                                          | Later (not built; at most a disabled "Coming later" label)      |
| ----------------------------------------------------------------- | --------------------------------------------------------------- |
| Market: **Bangladesh**                                            | Other countries (Europe), GDPR consent screens                  |
| Language: **English** (all text in one messages file)             | Bangla and other translations                                   |
| Ad platform: **Meta** (Facebook and Instagram)                    | Google, TikTok                                                  |
| Deliverables: **images and posts** (image + copy)                 | Video and reels                                                 |
| Chat channels: **the website, Instagram, Messenger and WhatsApp** | Other chat channels                                             |
| Currency: **BDT**                                                 | Other currencies                                                |
| Knowledge base starts **at the first chat**                       | Knowledge base built from ad interactions before the first chat |
| Pricing shown on the landing page, **not enforced**               | Plans, billing, entitlement gates                               |
| **Simulated** AI (scripted chat, generated texts, publishing)     | Real AI, real Meta API                                          |

If a feature is not in the left column, do not build it. Ask first.

## The journey

1. **Landing page** → "Start a free chat" (no account needed).
2. **System 1, intake chat:** the client chats with Alias (scripted, with quick replies). The chat
   produces a structured **brief**. Alias asks for the client's email when the brief is ready.
3. **Operator inbox:** staff see the live conversation, can hand it to the AI, supervise it and
   **take over** at any moment (and hand it back).
4. **Approvals:** for every output (brief, budget plan, creatives) **staff approve first, then the
   client approves**. The client can approve or request changes with a comment; every revision is
   kept as a new version.
5. **AG-4, budget planner:** turns the brief into a budget plan in BDT, with a research summary.
6. **System 2, creative studio:** "generates" Meta images and post copy for the approved plan.
7. **Connect Meta:** the client connects their Meta ad account in settings; staff see its status.
8. **System 3, publishing and insights:** the publishing queue "publishes", staff enter the
   results, and the client sees the numbers with a short summary.
9. **Knowledge base:** everything learned about the client is kept for future campaigns.

## Who uses it

- **Clients:** chat, approve the brief, budget plan and creatives, connect Meta, see campaign
  results, browse their history, change settings.
- **Alias staff (admin panel):** operator inbox, clients and their knowledge bases, briefs, the
  AG-4 planner, the creative studio, the publishing queue and campaigns, insights, staff and
  settings.

Sign-up (`/sign-up`) and sign-in (`/sign-in`) use **Better Auth** backed by PostgreSQL (email +
password, TOTP 2FA when required, optional Google OAuth). The first `super_admin` is promoted via
`pnpm bootstrap:admin -- --email <email>`, and additional staff (`platform_admin`) join through
single-use invite links created on `/admin/staff` (`/invite/[token]`).

## Try the workflow

Start the database and app ([Getting started](#getting-started)), then open http://localhost:3000.

1. Register a client account at `/sign-up` and sign in to use `/app/*`.
2. For the staff side, promote another account with `pnpm bootstrap:admin -- --email <email>` and sign
   in with it in a second browser or a private window. It can invite more staff from `/admin/staff`.

Then follow one campaign from start to results:

1. **Client:** create a workspace and a campaign, and tell Alias about the offer in the chat.
2. **Staff:** fill in the missing client facts in the **Inbox** (offer, goal, location, budget,
   duration), then **Generate brief** in the campaign's Brief step, approve it and send it.
3. **Client:** approve the brief, or request changes to get a second version.
4. **Staff and client:** the same for the **Budget** and the **Creatives** steps.
5. **Client:** connect Meta (simulated) in **Settings**.
6. **Staff:** publish in the **Live** step, then enter results for a period.
7. **Client:** see the numbers and the summary in the Live step.

`apps/web/e2e/journey.spec.ts` walks the same path in Playwright on every pull request. To fill a
local database with fictional clients, use `pnpm db:seed:demo`
([backend setup](docs/backend-setup.md#10-demo-data-seed-pnpm-dbseeddemo)).

## Tech stack

| Area            | Choice                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Monorepo        | pnpm workspaces + Turborepo                                                                     |
| Web app         | Next.js 16 (App Router), React 19, TypeScript (strict)                                          |
| Backend API     | Hono + OpenAPI (`apps/api`, mounted at `/api/[...path]` in Next.js)                             |
| Database & ORM  | PostgreSQL 18 (Docker locally, Neon in cloud) + Drizzle ORM                                     |
| Auth            | Better Auth (email/password, TOTP 2FA, optional Google OAuth), custom `authz` engine            |
| Local email     | Mailpit (SMTP + web UI via Docker Compose)                                                      |
| Styling         | Tailwind CSS v4 + shadcn/ui ([ADR 0001](docs/adr/0001-styling-system.md))                       |
| Data shapes     | Zod v4 schemas in `packages/contracts`                                                          |
| Text            | next-intl with English messages only (ready for Bangla later)                                   |
| Format and lint | Biome + ESLint (`lint:arch` boundary rules)                                                     |
| Tests           | Vitest (unit + integration), Playwright (E2E smoke tests)                                       |
| CI              | GitHub Actions, one job called `verify`                                                         |
| Hosting         | Vercel, with a preview deployment for every pull request                                        |
| Themes          | Light and dark, built from the same design tokens; a toggle, default follows the system setting |

Node.js ≥ 22.14, pnpm (the version in `package.json` `packageManager`), and Docker Desktop are required.

## Repository map

```
apps/api/                 Hono + OpenAPI backend, Drizzle schema/migrations, Better Auth, authz, platform-admin
apps/web/                 Next.js app: every route of the screen map, shells, /api/[...path] mount, /design
  src/app/                routes, in route groups for marketing, client and admin, plus /api/[...path]
  src/components/         design-system components (shadcn/ui) and shared UI
  src/styles/tokens.css   design tokens for the light and dark themes
  src/lib/                API clients (one per area) and small helpers
  messages/en.json        every user-facing string
  e2e/                    Playwright smoke tests
packages/contracts/       Zod schemas and types of the API
packages/config/          shared TypeScript presets and architecture lint rules
scripts/                  agent config sync, agent guard hook, dev:doctor (with tests)
docker-compose.yml        local PostgreSQL 18 and Mailpit services
.env.example              environment variable template for local development
docs/                     ADRs, backend setup guide, design system guide, agent docs, screen and flow map
.agents/                  AI agent rules and skills (source of truth)
```

Every major folder has its own `AGENTS.md` explaining what it does, how and why. Issue owners keep
their folders' `AGENTS.md` files up to date.

## Getting started

Prerequisites: **Node.js ≥ 22.14**, **pnpm** (`corepack enable`), and **Docker Desktop** (running).

1. Clone and install dependencies:

   ```sh
   git clone https://github.com/shahriarkhansakib/wiring.alias.git
   cd wiring.alias
   pnpm install
   ```

2. Create `.env` in the repository root with the minimal local configuration (avoid copying empty
   `KEY=` lines from `.env.example` for optional/defaulted variables, because env validation rejects
   empty strings for defaulted enums and port numbers):

   ```env
   NODE_ENV=development
   ALIAS_DB_ENV=dev
   DATABASE_URL=postgresql://alias:alias@localhost:5433/alias
   DATABASE_URL_DIRECT=postgresql://alias:alias@localhost:5433/alias
   BETTER_AUTH_SECRET=change-me-to-a-local-secret-at-least-32-chars
   BETTER_AUTH_URL=http://localhost:3000
   WEB_ORIGIN=http://localhost:3000
   TRUSTED_ORIGINS=http://localhost:3000
   ```

   See [`.env.example`](.env.example) for all available variables and
   [`docs/backend-setup.md`](docs/backend-setup.md) for Neon Postgres and Vercel setup.

3. Check your setup, start local Postgres + Mailpit (runs migrations and mandatory seeds), and
   start the app:

   ```sh
   pnpm dev:doctor     # checks Node, pnpm, dependencies, git hooks, Docker, and ports
   pnpm dev:services   # starts Docker Postgres + Mailpit, applies migrations and mandatory seeds
   pnpm dev            # http://localhost:3000 (web app + mounted /api/*)
   ```

4. Optional — create your first `super_admin` user: register at `http://localhost:3000/sign-up`,
   then promote that account from the CLI:

   ```sh
   pnpm bootstrap:admin -- --email <your-email>
   ```

   Sign in at `http://localhost:3000/sign-in` and open `/admin`.

Windows + Git Bash setup, step by step: [`CONTRIBUTING.md`](CONTRIBUTING.md).

Other commands: `pnpm check` (format and lint), `pnpm lint:arch` (architecture boundaries),
`pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration` (requires `pnpm dev:services`),
`pnpm test:e2e`, `pnpm test:scripts`, `pnpm db:check`, `pnpm db:migrate`, `pnpm db:studio`,
`pnpm db:reset`, `pnpm build`. The full list is in [`AGENTS.md`](AGENTS.md).

## How we work

Every change, by a person or an AI agent, follows one loop:

**issue (with acceptance criteria) → branch `<type>/<issue>-<slug>` → plan posted on the issue →
build with tests → draft PR with `Closes #N` → CI `verify` → review → squash merge**

`main` is protected: a pull request is required, squash merge only, linear history, no force push,
no deletion. The full rules are in [`AGENTS.md`](AGENTS.md) and
[`CONTRIBUTING.md`](CONTRIBUTING.md).

**You can't merge what you can't explain.** Every PR says what changed and why, in the author's
own words. Using AI to write code is fine; not understanding it is not.

## Roadmap

1. **Prototype (complete):** monorepo, tooling, CI, design system and the
   [screen and flow map](docs/screen-map.md).
2. **Real backend, B1 to B5 (complete, [ADR 0002](docs/adr/0002-real-backend.md)):** auth and staff
   invites, tenancy and campaigns, briefs, plans and creatives, conversations and the inbox, Meta
   connection, publishing and results, and the removal of the mock data.
