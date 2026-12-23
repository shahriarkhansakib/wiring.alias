# AGENTS.md — modules/campaigns

Campaigns (each campaign is a run, D3). Read `apps/api/AGENTS.md` first.

## What it does

Manages per-organisation campaigns (`campaigns` table): creation (starting blank at `stage: 'brief'`
with sequential per-organisation `number`), paginated listing (newest first), reading a single
campaign, and renaming. Every route enforces tenant authorization via `authorizeOrganisation`.

## How it works

**Wiring.** `index.ts` exports `createCampaignsInfrastructure(db)`, `createCampaignsUseCases(deps)`,
and `createCampaignsRouter(deps)`. The composition root (`src/composition/container.ts`) builds the
repository and use cases; `src/app.ts` mounts the router.

**Authorization.** Every use case calls `authorizationEngine.authorizeOrganisation(actor, organisationId, permission, tx?)`
with `'organisation:campaigns:read'` or `'organisation:campaigns:write'` and passes the resulting
branded `OrganisationScope` to `CampaignRepositoryPort`. Non-members and unassigned users receive
`404 NOT_FOUND`.

**Per-organisation numbering.** `createNext` in `infrastructure/campaign-repository.ts` runs inside
`unitOfWork.runInTransaction`. It locks the parent `organisations` row with `FOR UPDATE`, reads
`MAX(number)` for that organisation, and inserts `max + 1`, preventing gaps or duplicate-number
races under concurrent `POST` requests.

**Stage mapping.** The seven internal `RunStage` values (`intake`, `brief`, `plan`, `creatives`,
`publishing`, `live`, `results`) are mapped to the four UI steps (`brief`, `budget`, `creatives`,
`live`) in `packages/contracts/src/run.ts` (`mapRunStageToStep` / `RUN_STAGE_TO_STEP`). Dashboard
creation starts at `stage: 'brief'` (`step: 'brief'`); `intake` is reserved for chat-created
campaigns (B4). Client output approvals and publishing transitions advance `campaigns.stage` via the shared
`POST_APPROVAL_CAMPAIGN_STAGE` map exported from `domain/stage-transitions.ts` (`brief -> 'plan'`,
`plan -> 'creatives'`, `creatives -> 'publishing'`, `publishing -> 'live'`, `live -> 'results'`),
with `campaignRepository.updateStage` supporting an `expectedStages` current-stage guard.

**Audit.** `createCampaign` (`campaigns.created`) and `renameCampaign` (`campaigns.renamed`) append
an `audit_logs` entry inside the same transaction.

**Tables** (`infrastructure/schema.ts`):

| Table | Holds |
| --- | --- |
| `campaigns` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`, indexed), `number` (unique with `organisation_id`, `> 0`), `name`, `stage` (`RunStage` check constraint), `started_at`, `created_by_user_id` (FK → `user.id`, `on delete restrict`, indexed), `created_at`, `updated_at`. |

**Endpoints** (`http/routes.ts`):

| Route | Guard | Purpose |
| --- | --- | --- |
| `POST /api/v1/organisations/{id}/campaigns` | `requireAuth`, `authorizeOrganisation` | Create a blank campaign (`201`). |
| `GET /api/v1/organisations/{id}/campaigns` | `requireAuth`, `authorizeOrganisation` | List organisation campaigns, paginated, newest first (`200`). |
| `GET /api/v1/organisations/{id}/campaigns/{campaignId}` | `requireAuth`, `authorizeOrganisation` | Get one campaign (`200`). |
| `PATCH /api/v1/organisations/{id}/campaigns/{campaignId}` | `requireAuth`, `authorizeOrganisation` | Rename a campaign (`200`). |

## Why

- Locking the parent `organisations` row inside the transaction guarantees gap-free sequential
  numbers per organisation without retry loops.
- Requiring `OrganisationScope` on every repository method prevents cross-tenant queries at
  compile time.
