# AGENTS.md — apps/api/src/modules/plans

Per-campaign budget plan domain rules, Drizzle PostgreSQL schema, deterministic generator,
repository, use cases, and HTTP OpenAPI routes (`#157`, PR 1 + PR 2a + PR 2b + PR 3). Read
`apps/api/AGENTS.md` and `apps/api/src/modules/briefs/AGENTS.md` first.

## What it does

- `infrastructure/schema.ts`: defines the immutable `budget_plans` table (`apps/api/src/db/schema.ts`).
- `domain/types.ts`, `domain/ports.ts`, `domain/plan-generator.ts`: Q1 visibility rules,
  `PlanRepositoryPort`, deterministic v1 generation, and `generateDeterministicPlanV2` (regenerates
  from the approved brief and appends a bounded single-line revision note from `clientComment`).
- `infrastructure/plan-repository.ts`: Drizzle `PlanRepositoryPort` implementation (`createNextVersion`,
  queries, `findByIdForUpdate`, `recordStaffApproval`, `recordClientDecision`, `hasApprovedForCampaign`).
- `application/use-cases.ts`, `http/routes.ts`, `index.ts`: `generatePlan`, `listPlans`,
  `getLatestPlan`, `getPlan`, `listPlannerQueue` (`GET /api/v1/planner-queue`; `waitingForStaff=true` leaves out plans the
  client is reviewing), `approvePlan`
  (`POST .../plans/{planId}/approve`), `requestPlanChanges` (`POST .../plans/{planId}/request-changes`),
  `hasApprovedBudgetPlan(scope, campaignId, tx?)` wired into `creatives`, and
  `findApprovedBudgetPlan(scope, campaignId, tx?)` wired into `publishing` via `composition/container.ts`.

## How it works

- **Cross-module ports & stage rule:** `createPlansUseCases` reads campaigns (`findCampaignInOrg`),
  reads briefs (`findLatestBriefInOrg`), and advances campaign stages via `updateCampaignStage` using
  `POST_APPROVAL_CAMPAIGN_STAGE.plan` (`'creatives'`) from `campaigns/index.ts`.
- **Approvals, revisions & locking:** `generatePlan` uses `runWithAdvisoryLock`; `approvePlan` and
  `requestPlanChanges` lock rows via `findByIdForUpdate` and enforce Q1 visibility before role/status
  checks (`404` hidden `staff_review`, `403` client `internalOnly`, `409` invalid status). Client
  approval advances `campaigns.stage` to `'creatives'` and writes `audit_logs` in the same `UnitOfWork`
  transaction; client change requests mark `v1` `changes_requested` and create `v2` in `staff_review`
  without returning `v2` to the client.
