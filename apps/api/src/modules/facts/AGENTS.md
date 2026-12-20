# AGENTS.md — modules/facts

Structured 45-field intake facts (`client_facts`) and free-form business memory (`knowledge_facts`)
for an organisation. Read `apps/api/AGENTS.md` first.

## What it does

Manages two fact stores per organisation:

1. **Client Facts (`client_facts`)** — staff-only 45-field `ClientFacts` intake profile stored as a
   single validated JSONB `data` column (one row per organisation, lazily defaulted with
   `buildEmptyClientFacts` when absent) and updated atomically via partial JSONB merges.
2. **Knowledge Facts (`knowledge_facts`)** — concise per-organisation business statements
   (`source`: `'chat'`, `'brief'`, or `'campaign'`) readable and editable by both organisation
   members and `platform_staff`, ordered newest first (`learned_at DESC`).

## How it works

**Wiring.** `index.ts` exports `createFactsInfrastructure(db)`, `createFactsUseCases(deps)`, and
`createFactsRouter(deps)`. The composition root (`src/composition/container.ts`) wires both
repositories and use cases into `src/app.ts`.

**Authorization.**

- Every operation authorizes through `authorizationEngine.authorizeOrganisation(actor, organisationId, permission, tx?)`
  using `'organisation:facts:read'` / `'organisation:facts:write'` for `client_facts` and
  `'organisation:knowledge:read'` / `'organisation:knowledge:write'` for `knowledge_facts`.
- `client_facts` endpoints additionally require `scope.accessRole === 'platform_staff'` (`403 FORBIDDEN`
  for client `owner`/`member`, `404 NOT_FOUND` for non-members).
- `knowledge_facts` endpoints allow both `platform_staff` and client `owner`/`member` users on
  accessible organisations (`404 NOT_FOUND` for non-members or cross-organisation `campaignId`).
- Client/API callers may only create `'chat'`-sourced facts; `'brief'` and `'campaign'` sources are
  reserved for server-side workflows (`403 FORBIDDEN`).

**Atomic ClientFacts merge.** `ClientFactsRepositoryPort.upsertMerge` inserts or updates inside a
transaction using `jsonb` merge and validates the combined payload with `ClientFactsSchema` /
`normalizeClientFactsData`, ensuring concurrent field edits on different keys do not overwrite each
other.

**Audit.** `facts.client_facts_updated`, `facts.knowledge_created`, `facts.knowledge_updated`, and
`facts.knowledge_deleted` (plus rejected attempts via `runWithRejectionAudit`) are written to
`audit_logs` within the mutation transaction.

**Tables** (`infrastructure/schema.ts`):

| Table | Holds |
| --- | --- |
| `client_facts` | `id`, `organisation_id` (unique FK → `organisations.id`, `on delete restrict`), `data` (`jsonb`, default `'{}'`), `created_at`, `updated_at`. |
| `knowledge_facts` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`, indexed), `campaign_id` (nullable FK → `campaigns.id`, `on delete restrict`, indexed), non-blank `statement`, `source` (`'chat'`, `'brief'`, `'campaign'`), `created_by_user_id` (FK → `user.id`, `on delete restrict`), `learned_at`. |

**Endpoints** (`http/routes.ts`):

| Route | Guard | Purpose |
| --- | --- | --- |
| `GET /api/v1/organisations/{id}/client-facts` | `requireAuth`, `authorizeOrganisation`, `platform_staff` | Read normalised 45-field client facts (`200`). |
| `PATCH /api/v1/organisations/{id}/client-facts` | `requireAuth`, `authorizeOrganisation`, `platform_staff` | Atomically patch one or more client fact fields (`200`). |
| `GET /api/v1/organisations/{id}/knowledge-facts` | `requireAuth`, `authorizeOrganisation` | Paginated knowledge facts for an organisation, newest first (`200`). |
| `GET /api/v1/organisations/{id}/knowledge-facts/{factId}` | `requireAuth`, `authorizeOrganisation` | Read one knowledge fact (`200`). |
| `POST /api/v1/organisations/{id}/knowledge-facts` | `requireAuth`, `authorizeOrganisation` | Create a `'chat'`-sourced knowledge fact (`201`). |
| `PATCH /api/v1/organisations/{id}/knowledge-facts/{factId}` | `requireAuth`, `authorizeOrganisation` | Edit a knowledge fact statement (`200`). |
| `DELETE /api/v1/organisations/{id}/knowledge-facts/{factId}` | `requireAuth`, `authorizeOrganisation` | Delete a knowledge fact (`200`). |

## Why

- Storing `client_facts` as a single schema-validated `jsonb` column lets all 45 intake fields evolve
  via `@alias/contracts` without wide-table DDL migrations while retaining atomic per-key updates.
- Verifying optional `campaignId` ownership inside the target organisation prevents cross-tenant
  foreign key probing (`404 NOT_FOUND`).
- Separating `organisation:facts:*` (staff-only intake profile) from `organisation:knowledge:*`
  (client + staff shared facts) matches the Inbox vs `/app/history` & `/admin/clients/[id]`
  access boundary.
