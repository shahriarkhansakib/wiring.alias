# 0002. Real backend: a Hono API in this repo, Postgres, Better Auth

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

`wiring.alias` began as a frontend-only prototype on typed mock data. The owner has decided it is
now the main repository for the product, so the app must run on real accounts and real data:

- Every screen reads and writes database tables through a backend. No demo data in the app.
- A new client and a new campaign start blank. Demo clients exist only as a local seed script,
  for testing.
- `shahriarkhansakib/alias` (the earlier main repository, now a reference) already has a working
  backend in `apps/api`: Hono and OpenAPI, Drizzle on Postgres, Better Auth (email, 2FA, Google),
  a custom platform authorization engine, audit logs, `bootstrap:admin`, and mandatory seeds that
  are never demo data. It has no business tables and no client-organisation authorization.
- This repository is **public** and the team self-merges, so authentication, authorization and
  migrations carry the most risk.
- The prototype contracts (`packages/contracts`) describe one browser's fake state (`DemoState`,
  `Persona`). They are a draft for the schema, not a schema.

## Options considered

1. **Bring `apps/api` over from `alias` and mount it inside the Next.js app** (one route handler,
   `/api/[...path]`, serving the Hono app's `fetch`). Pro: one deploy, previews work, no proxy
   secret or second host, reuses reviewed auth code. Con: serverless connection limits (needs a
   pooled Postgres URL and a small pool); the client-IP rules of `alias` ADR 0002 must be adapted.
2. **Bring `apps/api` over and run it as a separate Node service**, as `alias` does. Pro: closest
   to `alias`. Con: a second host to run, a proxy and shared secret, previews that need their own
   API.
3. **Write a new backend with Next.js route handlers and server actions only.** Pro: least new
   structure. Con: throws away the reviewed auth and authorization code; mixes API and UI concerns.

## Decision

Option 1. `apps/api` (Hono, Drizzle, Better Auth, the authorization engine, audit logs) is copied
into this repository with the auth contracts, and its Hono app is mounted in a Next.js route
handler. Postgres is Neon in the cloud and Docker locally. Business tables are designed from the
product model, not copied from the prototype contracts. Every business table carries an
`organisation_id`, and every query passes through one organisation-level authorization function,
covered by cross-tenant integration tests. The AI replies, "generating…", Meta connection,
publishing and metrics stay **simulated, on the server**. Demo data lives only in a
`db:seed:demo` script that refuses any database not marked dev or staging.

## Consequences

- Easier: one deployment; real sign-in and a blank first run; reusing `alias` code.
- Harder: tenancy and authorization must be designed and tested before features build on them;
  migrations run in CI; secrets live in Vercel and Neon, never in the repo; agents still never read
  `.env*`, so the owner sets the environment up.
- Must now do: the milestones B1 to B5 (foundation, tenancy and campaigns, work stages,
  conversations, Meta and results with cleanup). Until each piece lands, the rules for the existing
  mock data layer stay in force. The `AGENTS.md` rules are updated by the PRs that make each piece
  real.
- Out of scope: real LLM calls, real Meta API calls, file uploads and storage, billing.
