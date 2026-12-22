# AGENTS.md — apps/api/src/modules/plans

Per-campaign budget plan domain rules, Drizzle PostgreSQL schema, deterministic generator, and
repository layer (`#157`, PR 1 + PR 2a). Read `apps/api/AGENTS.md` and
`apps/api/src/modules/briefs/AGENTS.md` first.

## What it does (PR 1 + PR 2a scope)

- `infrastructure/schema.ts`: defines the immutable `budget_plans` table (re-exported via
  `apps/api/src/db/schema.ts`).
- `domain/types.ts` & `domain/ports.ts`: defines Q1 visibility helpers
  (`CLIENT_VISIBLE_PLAN_STATUSES`), domain record/input types, and `PlanRepositoryPort`.
- `domain/plan-generator.ts`: deterministically generates budget plans from an approved brief using
  the AG-4 50% / 30% / 20% placement split (`facebook_feed` gets any rounding remainder) and the
  `total / 20_000` to `total / 12_000` message-range ratio, throwing `ValidationError` (`400`) if
  budget falls outside `0..2_147_483_647` poisha or `durationDays <= 0`.
- `infrastructure/plan-repository.ts`: implements `PlanRepositoryPort` (`createNextVersion` with
  parent campaign lock + `23505` -> `ConflictError`, Q1-filtered reads, oldest-first paginated
  `listPlannerQueue`, and `hasApprovedForCampaign`).

Application use cases, HTTP OpenAPI routes, approvals/`request-changes`, and `container.ts`/`app.ts`
wiring are deferred to PR 2b and follow-up PRs.

## How it works

- **Immutable versions:** each campaign has sequential versions (`version > 0`, unique
  `(campaign_id, version)`). `createNextVersion` locks the parent `campaigns` row (`FOR UPDATE`)
  before computing `max(version) + 1`, and maps `23505` unique violations to `ConflictError` (`409`).
- **No separate approvals table:** staff and paired client decision fields live directly on
  `budget_plans` with SQL `CHECK` constraints, matching `briefs`.
- **Q1 & tenant scoping:** organisation-scoped queries require a branded `OrganisationScope`;
  `listPlannerQueue` filters to accessible organisations in `stage = 'plan'` with an approved brief.

## Why

Splitting domain + generator + repository (PR 2a) from use cases + HTTP routes (PR 2b) keeps PRs
within reviewable size while pinning every calculation, SQL check, and boundary rule with tests.
