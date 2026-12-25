# AGENTS.md: apps/api/src/modules/creatives

Backend module for **creative sets** (versioned creatives + staff-first, then client approval records) and the staff **creative board** (Product/Background assets, Ad ideas with one final selection, and folder-style Ad projects with assets and text files).

## What it does

- Exposes OpenAPI routes under `/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets*`, `/api/v1/organisations/{id}/creative-board*`, uploaded image routes `POST /api/v1/organisations/{id}/media` and `GET /api/v1/organisations/{id}/media/{mediaId}` (all behind `authorizeOrganisation`), and the staff-only paginated `GET /api/v1/creative-queue` (`requirePlatformAccess`, `403` for clients) listing campaigns in `creatives` stage with an approved budget plan across all accessible organisations (`waitingForStaff=true` leaves out sets the client is reviewing).
- Stores 9 PostgreSQL tables in `infrastructure/schema.ts`:
  - `creative_sets`, `creatives`, `creative_set_approvals` (FK `decided_by_id` -> `"user"(id)` on delete restrict)
  - `creative_board_assets`, `creative_board_ideas` (partial unique index for at most one `is_selected_final = true` per organisation), `creative_board_folders`, `creative_board_folder_assets`, `creative_board_folder_text_files`
  - `creative_media` (uploaded JPEG/PNG/WebP metadata, unique random `storage_key`, `size_bytes` 1..4 MiB)
- Generates deterministic ad copy from the approved brief (`domain/creative-generator.ts`, no external LLM calls) with one neutral placeholder image (`/demo/creative-placeholder.svg`), stripping any `" — Revised per feedback: ..."` suffix from revised briefs. A key message that is internal text (`src/shared/public-copy.ts`, saved by briefs older than issue #209) or only repeats the offer is not printed. Regenerating cycles brief-based angles without copying `feedback` into ad text and preserves any staff-chosen image (`imageSrc !== '/demo/creative-placeholder.svg'`).

## How it works

- Every table has `organisation_id uuid not null references organisations(id) on delete restrict` (indexed), `created_at`/`updated_at timestamptz`, and UUID PKs from `generateId`.
- `image_src` is validated on write (`isSafeImageSrc` in `@alias/contracts`: app-served `/demo/...` paths, `/api/v1/organisations/<uuid>/media/<uuid>`, or `https:` URLs only) and guarded by a DB `CHECK` constraint (`LIKE '/demo/%' OR LIKE 'https://%' OR LIKE '/api/v1/organisations/%/media/%'`). Whenever a creative or board asset saves an uploaded media path, `assertValidOwnedImageSrc` verifies that the organisation ID matches and the `creative_media` row exists in that organisation.
- Uploaded images go through `ObjectStoragePort` (`infrastructure/storage-local.ts` for dev/CI/local `next start`, `infrastructure/storage-r2.ts` via `@aws-sdk/client-s3` for Cloudflare R2). Production is decided strictly by `VERCEL_ENV === 'production'` (never `NODE_ENV`). Missing R2 settings never throw during container startup — only media upload/read routes return `503` with one clear log line naming the missing variables, and never fall back to disk.
- `POST .../media` (staff only) caps the raw request body stream before buffering (`413` over limit; 4 MiB max file size), detects JPEG/PNG/WebP strictly from magic bytes (`domain/media.ts`, no SVG/HTML/GIF), stores bytes under a random UUID key (`orgs/<orgId>/media/<mediaId>.<ext>`), and writes to storage before inserting the DB row (best-effort `deleteObject` on DB failure). `GET .../media/{mediaId}` serves bytes privately with `X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=31536000, immutable`.
- Clients only see sets in `client_review`, `changes_requested`, or `approved` (`staff_review` returns `404`). Only platform staff can generate, edit, regenerate, internally approve, send to client, or access the creative board (`403` for clients in the same org; `404` cross-tenant). Client approval advances `campaigns.stage` from `'creatives'` to `'publishing'` in the same transaction using `POST_APPROVAL_CAMPAIGN_STAGE.creatives` and a current-stage guard (`409` on stage mismatch).
- Deleting a board asset removes dependent ideas and clears any final selection in the same transaction. `select-final` locks the organisation row (`FOR UPDATE`) so concurrent calls serialize cleanly and leave exactly one selected idea.
- Generating a v1 creative set enforces both the approved-budget-plan gate (`hasApprovedBudgetPlan(scope, campaignId, tx)`) and an approved brief (`findApprovedBrief(scope, campaignId, tx)`, wired in `composition/container.ts` to `briefs`) inside the transaction, rejecting missing approvals with `409 Conflict` (`ConflictError`). Regenerating also reads the approved brief and rejects missing approvals with `409`.

## Why

Keeps tenant isolation, approval transitions, and `image_src` validation enforced on the server behind ports and Drizzle repositories, matching ADR 0002 and the sibling `briefs`/`campaigns` modules.
