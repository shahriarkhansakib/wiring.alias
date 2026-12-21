# AGENTS.md — apps/api/src/modules/plans

Database foundation for per-campaign budget plan versions, two-sided approvals, and client
change requests (`#157`, PR 1). Read `apps/api/AGENTS.md` and `apps/api/src/modules/briefs/AGENTS.md`
first.

## What it does (PR 1 scope)

Defines the Drizzle PostgreSQL schema in `infrastructure/schema.ts` for `budget_plans` and
re-exports it from `apps/api/src/db/schema.ts`. Domain types, repositories, deterministic plan
generation, HTTP OpenAPI routes, and container wiring are deferred to PR 2.

## How it works

- **Immutable version rows:** each campaign has sequential versions (`version > 0`, enforced unique
  by `uq_budget_plans_campaign_version` on `(campaign_id, version)`). Client change requests close
  the current version (`changes_requested`) so `version + 1` can be inserted without mutating history.
- **No separate approvals table:** following the `briefs` schema pattern approved in `#140`,
  `staff_approved_by_user_id` / `staff_approved_at` and paired client decision fields
  (`client_decision`, `client_decided_by_user_id`, `client_decided_at`, `client_comment`) live
  directly on `budget_plans` with SQL `CHECK` constraints enforcing valid state combinations.
- **Money and ranges:** `total_poisha` is stored as a non-negative `integer` (poisha, capped at
  `PLAN_MAX_AMOUNT_POISHA = 2_147_483_647` in `@alias/contracts`), `duration_days > 0`, and
  `expected_messages_high >= expected_messages_low >= 0`. Placement split (`allocations`) and
  research lists are non-empty JSONB arrays checked at both SQL and contract boundaries.
- **Tenant & referential integrity:** `organisation_id` (`on delete restrict`, indexed) and
  `campaign_id` (`on delete restrict`, indexed) isolate data per organisation; user foreign keys
  use `on delete restrict`.

## Why

Keeping the PR 1 foundation limited to contracts, permissions (`organisation:plans:read`,
`organisation:plans:write`), schema, migration, and Postgres constraint tests keeps migration reviews
small and avoids journal collisions before PR 2 adds runtime use cases and routes.
