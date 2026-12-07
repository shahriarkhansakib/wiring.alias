# Alias prototype (`wiring.alias`)

A clickable, frontend-only prototype of **Alias**, built with Next.js and running entirely on mock
data. It looks and behaves close to the real product, but there is no backend, no database and no
real AI behind it.

> **Status:** the walking skeleton is complete. The tooling, design system and demo data are in
> place, and every screen of the map works end to end ([Demo the prototype](#demo-the-prototype)).
> Each screen's _Later_ items are left for the team. Items marked _(planned)_ come with later issues (see the Roadmap).

## What Alias is

Alias is a B2B marketing agency for businesses that run online ads, plus the AI multi-agent
platform that does the agency's work. A client chats with Alias. Alias turns the chat into a brief,
plans the budget, creates the ads, publishes them on the client's own ad account, measures the
results and uses them to make the next campaign better. A human from Alias's staff can supervise,
take over and approve every step.

## Why this prototype exists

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

| In the MVP (we build it)                                                            | Later (not built; at most a disabled "Coming later" label)      |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Market: **Bangladesh**                                                              | Other countries (Europe), GDPR consent screens                  |
| Language: **English** (all text in one messages file)                               | Bangla and other translations                                   |
| Ad platform: **Meta** (Facebook and Instagram)                                      | Google, TikTok                                                  |
| Deliverables: **images and posts** (image + copy)                                   | Video and reels                                                 |
| Chat channel: **the website**                                                       | Messenger and WhatsApp                                          |
| Currency: **BDT**                                                                   | Other currencies                                                |
| Knowledge base starts **at the first chat**                                         | Knowledge base built from ad interactions before the first chat |
| Pricing shown on the landing page, **not enforced**                                 | Plans, billing, entitlement gates                               |
| **Simulated** AI (scripted chat, fake "generating…", fake publishing, fake metrics) | Real AI, real Meta API                                          |

If a feature is not in the left column, do not build it. Ask first.

## The journey the prototype demonstrates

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
8. **System 3, publishing and insights:** the publishing queue "publishes", the campaign shows
   fake performance metrics, and an insights agent suggests the next run.
9. **Knowledge base:** everything learned about the client is kept for future campaigns.

## Who uses it

- **Clients:** chat, approve the brief, budget plan and creatives, connect Meta, see campaign
  results, browse their history, change settings.
- **Alias staff (admin panel):** operator inbox, clients and their knowledge bases, briefs, the
  AG-4 planner, the creative studio, the publishing queue and campaigns, insights, staff and
  settings.

There is no real sign-in. A realistic fake sign-in screen plus a **"View as"** switcher (client,
operator, admin), in a demo toolbar clearly marked as not part of the product, lets one person
click through both sides. Demo data is kept in the browser, and a **Reset demo** button restores
it.

## Demo the prototype

Run `pnpm dev` and open http://localhost:3000. The **Demo** toolbar at the top of every page is a
tool for the team, not part of the product.

**The three personas** (the toolbar's **View as**; everyone is invented):

| Persona       | Role     | Sees                                                               |
| ------------- | -------- | ------------------------------------------------------------------ |
| Farzana Akter | Client   | Kanchan Bake House (the story) and Kanchan Catering (the switcher) |
| Tanvir Hasan  | Operator | The two Kanchan clients only, not Shapla Weaves                    |
| Nusrat Jahan  | Admin    | Every client, and the Staff page                                   |

**The checkpoints** (the toolbar's **Reset demo**) are named points of the story of run 1 at
Kanchan Bake House: Start, Intake in progress, Brief in staff review, Brief in client review,
Brief approved, Plan in client review, Plan approved, Creatives in client review, Creatives
approved, Meta connected, Results in. Reset to one to show a screen without clicking up to it;
the [screen map](docs/screen-map.md#demo-checkpoints) says what each one holds.

**A 2-minute click path** through the whole journey, from the Start checkpoint (each line
starts with the persona to pick in View as):

1. **Visitor:** on `/`, **Start a free chat**; pick the four quick replies; give any email. You
   are now Farzana.
2. **Tanvir:** on the dashboard, **Review the next brief** → **Approve → send to client**.
3. **Farzana:** Home → **Review your brief** → **Approve**. (Or **Request changes** first: Tanvir
   then approves v2.)
4. **Tanvir:** **Planner** → **Generate plan** → **Approve → send to client**.
   **Farzana:** **Review your budget plan** → **Approve**.
5. **Tanvir:** **Studio** → **Generate creatives** → **Approve → send to client**.
   **Farzana:** **Review your creatives** → **Approve all**, then **Connect Meta** (Home asks).
6. **Tanvir:** **Publishing** → **Publish to Meta** → **Open the campaign**.
7. Toolbar: **Skip to results** (the campaign's 14 days pass). Tanvir sees the numbers, the
   analysis and the next-run recommendations. **Farzana:** Home → **See your results** shows the
   numbers and the summary only.

`e2e/journey.spec.ts` walks the same path in Playwright on every pull request.

## Tech stack

| Area            | Choice                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Monorepo        | pnpm workspaces + Turborepo                                                                     |
| App             | Next.js 16 (App Router), React 19, TypeScript (strict)                                          |
| Styling         | Tailwind CSS v4 + shadcn/ui ([ADR 0001](docs/adr/0001-styling-system.md))                       |
| Data shapes     | Zod v4 schemas in `packages/contracts`                                                          |
| Text            | next-intl with English messages only (ready for Bangla later)                                   |
| Format and lint | Biome                                                                                           |
| Tests           | Vitest (unit), Playwright (smoke tests of the journey)                                          |
| CI              | GitHub Actions, one job called `verify`                                                         |
| Hosting         | Vercel, with a preview deployment for every pull request                                        |
| Themes          | Light and dark, built from the same design tokens; a toggle, default follows the system setting |

Node.js ≥ 22.14 and pnpm (the version in `package.json` `packageManager`) are required.

## Repository map

```
apps/web/                 Next.js app: every route of the screen map, shells, demo toolbar, /design
  src/app/                routes, in route groups for marketing, client and admin
  src/components/         design-system components (shadcn/ui) and shared UI
  src/styles/tokens.css   design tokens for the light and dark themes
  src/lib/data/           data-access layer: the only code that touches mock data
  src/mocks/              typed fixtures and the demo story (fictional businesses only)
  messages/en.json        every user-facing string
  e2e/                    Playwright smoke tests
packages/contracts/       Zod schemas and types (money in BDT, every entity, the demo state)
packages/config/          shared TypeScript presets and architecture lint rules
scripts/                  agent config sync, agent guard hook, dev:doctor (with tests)
docs/                     ADRs, design system guide, agent docs, screen and flow map
.agents/                  AI agent rules and skills (source of truth)
```

Every major folder has its own `AGENTS.md` explaining what it does, how and why. Issue owners keep
their folders' `AGENTS.md` files up to date.

## Getting started

```sh
git clone https://github.com/shahriarkhansakib/wiring.alias.git
cd wiring.alias
pnpm install
pnpm dev:doctor   # checks Node, pnpm, dependencies, git hooks and port 3000
pnpm dev          # http://localhost:3000
```

Windows + Git Bash setup, step by step: [`CONTRIBUTING.md`](CONTRIBUTING.md).

Other commands: `pnpm check` (format and lint), `pnpm lint:arch` (architecture boundaries),
`pnpm typecheck`, `pnpm test:unit`, `pnpm test:e2e`, `pnpm test:scripts`, `pnpm build`. The
full list is in [`AGENTS.md`](AGENTS.md).

## How we work

Every change, by a person or an AI agent, follows one loop:

**issue (with acceptance criteria) → branch `<type>/<issue>-<slug>` → plan posted on the issue →
approval → build with tests → draft PR with `Closes #N` → CI `verify` → review → squash merge**

`main` is protected: a pull request is required, squash merge only, linear history, no force push,
no deletion. The full rules are in [`AGENTS.md`](AGENTS.md) and
[`CONTRIBUTING.md`](CONTRIBUTING.md).

**You can't merge what you can't explain.** Every PR says what changed and why, in the author's
own words. Using AI to write code is fine; not understanding it is not.

## Roadmap

1. **Foundation (Sakib):** monorepo, tooling and CI → design system (tokens, core components,
   styling ADR) → [screen and flow map](docs/screen-map.md) → walking skeleton of the whole
   journey.
2. **Expansion (team):** small issues, one PR each, grouped by system. Each one deepens one part
   of the skeleton. Every developer's first issue is onboarding: trace one screen from route to
   component to data function to mock, and document it.
3. **Then:** the team moves to the main Alias repository after its milestone M1.
