# AGENTS.md — modules/briefs

Immutable campaign brief versions and the two-sided D6 approval / change-request workflow. Read
`apps/api/AGENTS.md` first.

## What it does

Manages versioned campaign briefs (`briefs` table, sequential `version >= 1` per campaign):
deterministic server-side v1 brief generation from `ClientFacts` (no external LLM calls), Q1 visibility filtering (hiding `staff_review` drafts from client users), staff
internal sign-off (`internalOnly: true`) and release to `client_review`, client final approval
(advancing the campaign stage to `'plan'` and recording a brief `KnowledgeFact`), and client
change requests (marking the current version `changes_requested` and creating an immutable next
version in `staff_review`).

## How it works

**Wiring.** `index.ts` exports `createBriefsInfrastructure(db)`, `createBriefsUseCases(deps)`, and
`createBriefsRouter(deps)`. The composition root (`src/composition/container.ts`) builds the
repository and use cases; `src/app.ts` mounts the router.

**Authorization and Q1 visibility.** Every use case calls
`authorizationEngine.authorizeOrganisation(actor, organisationId, permission, tx?)` with
`'organisation:briefs:read'` or `'organisation:briefs:write'` and passes the resulting branded
`OrganisationScope` to `BriefRepositoryPort`.

- `platform_staff` has `visibility: 'all'` (sees `staff_review`, `client_review`,
  `changes_requested`, `approved`).
- Client `owner`/`member` users have `visibility: 'client_visible'` (`client_review`,
  `changes_requested`, `approved` only): reading a `staff_review` brief by id returns
  `404 NOT_FOUND` and list/latest queries filter unapproved drafts out.

**Immutability, locking, and D6 workflow.** Mutation use cases (`generateBrief`, `approveBrief`,
`requestBriefChanges`) run inside `unitOfWork` transactions (`runWithAdvisoryLock` keyed by
campaign or `findByIdForUpdate` row locks) to keep per-campaign versions gap-free and prevent
concurrent status transitions:

- `generateBrief` (`platform_staff` only, campaign in `'brief'` stage, no existing brief) validates
  that all five required client facts (`offer`, `goal`, `areas`, `budget`, `duration`) are
  present (throwing `409 Conflict` with machine-readable `details` when any are missing, never
  inventing demo business defaults), uses `domain/brief-generator.ts` with `ClientFacts`,
  `organisationName` fallback, and neutral optional defaults to create `v1` in `staff_review`.
  The key message is printed in the client's ads, so it is the selling point, brand positioning or
  description, else the client's own offer. Knowledge facts are never used for it: they also hold
  budgets, chat answers, staff notes and our own approval records.
- `approveBrief` checks caller role and brief status:
  - `platform_staff` on `staff_review` with `{ internalOnly: true }` records `staffApprovedByUserId`
    and `staffApprovedAt` while keeping `staff_review`; without `internalOnly`, moves status to
    `client_review`.
  - Client `owner`/`member` on `client_review` sets `clientDecision: 'approved'`, moves status to
    `approved`, advances the campaign `stage` to `'plan'` via `POST_APPROVAL_CAMPAIGN_STAGE.brief`
    (`campaigns/index.ts`), and appends a `'brief'` `KnowledgeFact`.
- `requestBriefChanges` (client `owner`/`member` on `client_review`, non-blank comment required)
  marks the current version `changes_requested` with `clientComment`, generates a deterministic next
  version (`version + 1`) in `staff_review` without copying `clientComment` into `keyMessage` or
  any public brief field (staff still see `clientComment` alongside the brief). A previous key
  message that `src/shared/public-copy.ts` recognises as internal text (saved before issue #209) is
  replaced by the offer.

**Audit.** `briefs.generated`, `briefs.staff_approved`, `briefs.client_approved`, and
`briefs.changes_requested` (plus rejections via `runWithRejectionAudit`) are written to `audit_logs`
within the same transaction.

**Tables** (`infrastructure/schema.ts`):

| Table | Holds |
| --- | --- |
| `briefs` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`, indexed), `campaign_id` (FK → `campaigns.id`, `on delete restrict`), `version` (`> 0`, unique with `campaign_id`), `status` (`draft`, `staff_review`, `client_review`, `changes_requested`, `approved`), brief fields (`business_name`, `offer`, `goal`, `audience_areas`, `audience_age_min/max`, `audience_interests`, `budget`, `duration_days`, `key_message`, `tone`), staff approval and client decision/comment columns, `created_at`, `updated_at`. |

**Endpoints** (`http/routes.ts`):

| Route | Guard | Purpose |
| --- | --- | --- |
| `GET /api/v1/brief-queue` | `requireAuth`, `requirePlatformAccess` (staff only) | Paginated queue of campaigns at the Brief step that wait for staff, across all accessible organisations: no brief yet (`brief: null`) or the latest one is in `staff_review` (`200`, `403` for clients). |
| `GET /api/v1/organisations/{id}/briefs` | `requireAuth`, `authorizeOrganisation` | List brief versions for `campaignId` ordered by `version ASC`, filtered by Q1 visibility (`200`). |
| `POST /api/v1/organisations/{id}/briefs` | `requireAuth`, `authorizeOrganisation` (`platform_staff`) | Deterministically generate v1 brief in `staff_review` (`201`, `409` if exists or wrong stage). |
| `GET /api/v1/organisations/{id}/campaigns/{campaignId}/brief` | `requireAuth`, `authorizeOrganisation` | Get latest brief visible to the caller for a campaign (`200`, `brief: null` when none visible). |
| `GET /api/v1/organisations/{id}/briefs/{briefId}` | `requireAuth`, `authorizeOrganisation` | Get a specific brief version (`200`, `404` when hidden by Q1 or missing). |
| `POST /api/v1/organisations/{id}/briefs/{briefId}/approve` | `requireAuth`, `authorizeOrganisation` | Staff internal sign-off / send-to-client, or client final approval (`200`). |
| `POST /api/v1/organisations/{id}/briefs/{briefId}/request-changes` | `requireAuth`, `authorizeOrganisation` (client) | Request changes with required comment and create immutable next version in `staff_review` (`200`). |

## Why

- Keeping every version immutable preserves full client/staff review history without separate
  diff/approval tables (`staffApproved*` and `clientDecided*` live directly on the version row).
- Server-side deterministic generation makes brief creation fast, reproducible in tests, and free
  of external provider dependencies.
- Enforcing Q1 visibility inside both the use cases and repository queries ensures unapproved drafts
  never leak to client users.
