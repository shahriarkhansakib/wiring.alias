# AGENTS.md — apps/api/src/modules/publishing

Owns the 6 tables for Meta connections (simulated), published campaigns, published posts,
campaign metrics snapshots, post analytics, and campaign insights (Issue #142, B2.11).

## What it does

- Stores each organisation's simulated Meta ad account connection (`meta_connections`).
- Tracks published campaigns (`published_campaigns`), gated on a connected Meta account and an
  approved creative set (`creative_sets.id` FK, migration `0006`).
- Stores simulated Facebook/Instagram posts (`published_posts`) with bounded `content`
  (`1..2200` chars) and safe `image_url` (`/demo/%` or `https://%`).
- Stores period metrics snapshots (`campaign_metrics_snapshots`) with unique
  `(campaign_id, period_from, period_to)` to prevent duplicates (CTR/CPC derived on read).
- Stores post analytics (`post_analytics`) without a duplicate `platform` column; `platform` is
  joined from `published_posts` and `engagementRate` is computed on read.
- Lets staff correct or delete a recorded period, also for paused and ended campaigns. Periods of one
  campaign may not share a day (both ends are included), so no day is counted twice.
- Builds one insight per recorded period from its numbers when it is read (`buildResultsSummary`), so
  the summary always matches a correction. Staff also get `findings` and `recommendations` (D14),
  which are empty until a real analysis writes them. The `campaign_insights` table is no longer used;
  drop it with the next migration.

## How it works

- `domain/types.ts` and `domain/ports.ts`: pure types, `calculateEngagementRate`,
  `isAllowedPostImageUrl`, and `PublishingRepositoryPort`.
- `infrastructure/schema.ts`: Drizzle schema for all 6 tables, all carrying `organisation_id uuid
  not null references organisations(id) on delete restrict` (indexed).
- `infrastructure/publishing-repository.ts`: Drizzle repository using `resolveExecutor(db, tx)` and
  mapping Postgres unique violations (`23505`) to `ConflictError` (`409`).
- `application/use-cases.ts`: owner/staff Meta connection gating, publishing gates (`publishing` stage or legacy `creatives` recovery + connected Meta + approved creative set + approved budget plan from `plans` -> `409`, server reads `budgetPoisha` from the approved plan, advisory lock + `23505` -> `409`, guarded stage advancement `publishing -> live`), lifecycle transitions (`pause` / `resume` for `owner` or `platform_staff`, `end` for `platform_staff` only, status-guarded atomic `UPDATE` independent of `campaigns.stage`), `recordCampaignResults` published-campaign gate (`409` before publish, allowed after Meta disconnect, advances `live -> results` on first snapshot), `updateCampaignResults` and `deleteCampaignResults` (staff only; `changeResults` runs every change to results under one advisory lock per campaign; `409` with detail `RESULTS_PERIOD_OVERLAPS` or, when `expectedUpdatedAt` is not the saved `updatedAt`, `RESULTS_CHANGED_BY_OTHERS`), transactional `audit_logs` (`publishing.meta_connected`, `publishing.meta_disconnected`, `publishing.campaign_published`, `publishing.campaign_paused`, `publishing.campaign_resumed`, `publishing.campaign_ended`, `publishing.results_recorded`, `publishing.results_updated` with the old and new numbers, `publishing.results_deleted` with the old ones, plus `rejected` audits via `runWithRejectionAudit`), paginated staff publishing queue (`listPublishingQueue` scoped via `findAccessibleOrganisationIds` with computed `queueStatus` and `missing` blockers), D14 insights split, and derived CTR/CPC/engagementRate.
- `http/routes.ts`: OpenAPI routes under `/api/v1/organisations/{id}/...` (including `POST .../campaigns/{campaignId}/pause`, `/resume`, `/end`, and `PUT` / `DELETE .../campaigns/{campaignId}/results/{resultId}`) plus paginated staff-only `GET /api/v1/publishing-queue` (`readyToPublish=true` returns only `queueStatus: 'ready_to_publish'`; keep its SQL in step with how `queueStatus` is worked out).
- `index.ts`: public entry point for the module.

## Why

- Keeps simulated publishing and analytics deterministic and server-side with zero real Meta/LLM
  calls.
- Enforces tenant isolation (`organisation_id`), approval gating, and D14 insight redaction at the
  boundary.
- Complete across PR 1 (#170 schema + migration + repositories), PR 2 (#171 use cases + OpenAPI
  routes + unit tests), and PR 3 (web integration via `apps/web/src/lib/publishing-api.ts`).
