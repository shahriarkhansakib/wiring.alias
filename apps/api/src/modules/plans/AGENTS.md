# AGENTS.md — apps/api/src/modules/plans

Per-campaign budget plan domain rules, Drizzle PostgreSQL schema, deterministic generator,
repository, use cases, and HTTP OpenAPI routes (`#157`, PR 1 + PR 2a + PR 2b). Read
`apps/api/AGENTS.md` and `apps/api/src/modules/briefs/AGENTS.md` first.

## What it does

- `infrastructure/schema.ts`: defines the immutable `budget_plans` table (`apps/api/src/db/schema.ts`).
- `domain/types.ts`, `domain/ports.ts`, `domain/plan-generator.ts`: Q1 visibility rules,
  `PlanRepositoryPort`, and deterministic 50% / 30% / 20% budget plan generation (`ValidationError`
  when budget is outside `0..2_147_483_647` poisha or `durationDays <= 0`).
- `infrastructure/plan-repository.ts`: Drizzle `PlanRepositoryPort` implementation.
- `application/use-cases.ts`, `http/routes.ts`, `index.ts`: `generatePlan` (`POST /organisations/{id}/plans`),
  `listPlans`, `getLatestPlan`, `getPlan`, and staff `listPlannerQueue` (`GET /api/v1/planner-queue`),
  wired into `composition/container.ts` and `app.ts`.

Approvals, `request-changes`, `campaigns.stage` updates, the creatives plan-approved gate, and
frontend UI integration belong to follow-up PRs.

## How it works

- **Cross-module ports:** `createPlansUseCases` reads campaigns (`findCampaignInOrg`) and briefs
  (`findLatestBriefInOrg`) via injected callbacks in `composition/container.ts`, keeping module
  boundaries strict.
- **Advisory lock & 409 safety:** `generatePlan` uses `runWithAdvisoryLock` on `campaignId`, checks
  brief `'approved'` status and duplicate plans, maps `23505` unique races to `ConflictError`, and
  writes `plans.generated` (or `rejected`) to `audit_logs` inside `UnitOfWork`.
- **Q1 & tenant scoping:** organisation endpoints authorize via `authorizeOrganisation`; clients see
  only `client_review`, `changes_requested`, or `approved` plans, and `GET /api/v1/planner-queue`
  returns `403` for non-staff callers.
