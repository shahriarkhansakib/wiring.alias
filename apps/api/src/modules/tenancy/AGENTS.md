# AGENTS.md — modules/tenancy

Client organisations, memberships, and brands. Read `apps/api/AGENTS.md` first.

## What it does

Stores the core multi-tenant ownership model for client workspaces:

- `organisations`: client organisations created by users.
- `organisation_members`: memberships linking users to organisations as `owner` or `member`.
- `brands`: brands belonging to an organisation.
- HTTP endpoints under `/api/v1/organisations`: create (with owner membership, per-user 5-org cap, and rate limiting), list (paginated; all for platform admins, member orgs for clients), get, and rename (owner or platform staff).

## How it works

**Wiring.** `index.ts` exports `createTenancyInfrastructure(db)`, `createTenancyUseCases(deps)`, and `createTenancyRouter(deps)`, which `src/composition/container.ts` and `src/app.ts` wire together.

**Use cases & HTTP** (`application/organisations.ts`, `http/routes.ts`):
- `createOrganisation`: checks per-user `RateLimiterPort` (`tenancy:org:create:<userId>`, default 10 attempts / 15 min), serializes per user with `unitOfWork.runWithAdvisoryLock`, enforces `MAX_ORGANISATIONS_PER_USER` (5) throwing `ORGANISATION_LIMIT_REACHED` (409), creates organisation + `owner` membership via `createWithOwner`, and writes `tenancy.organisation.created` / `tenancy.organisation.create.rejected` audit logs.
- `listOrganisations`: calls `authzEngine.findAccessibleOrganisationIds` and paginates via `listByIds`.
- `getOrganisation`: checks `authorizeOrganisation(..., 'organisation:read')` and returns the organisation.
- `renameOrganisation`: checks `authorizeOrganisation(..., 'organisation:write', tx)`, restricts rename to `owner` or `platform_staff` (403 `tenancy.organisation.rename.rejected` for `member`), treats renaming to the same name as a `noop` audit entry, and writes `tenancy.organisation.renamed` on change.

**Ports** (`domain/ports.ts`): `OrganisationRepositoryPort`, `OrganisationMemberRepositoryPort`, and
`BrandRepositoryPort`. Every organisation-owned repository method requires a branded
`OrganisationScope` from `modules/authz` (`authorizeOrganisation`), so callers cannot query or
mutate an organisation, its members, or its brands without passing the tenant check. Every
repository method also accepts an optional `TransactionContext` (`shared/unit-of-work.ts`) and
resolves its Drizzle executor via `db/executor.ts`'s `resolveExecutor`. Primary keys are generated
with `shared/id.ts`'s `generateId()` (UUIDv7).

**Tables** (`infrastructure/schema.ts`):

| Table | Holds |
| --- | --- |
| `organisations` | `id`, `name`, `created_by_user_id` (FK → `user.id`, `on delete restrict`, indexed), `created_at`, `updated_at`. |
| `organisation_members` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`), `user_id` (FK → `user.id`, `on delete restrict`, indexed), `role` (`owner` or `member` check constraint), unique `(organisation_id, user_id)`, `created_at`, `updated_at`. |
| `brands` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`, indexed), `name`, `created_at`, `updated_at`. |

## Why

- Every business table carries `organisation_id uuid not null` with `on delete restrict` so deleting
  a user or organisation never silently cascades away client or campaign data.
- `(organisation_id, user_id)` is unique at the database level so a user cannot hold duplicate
  memberships in the same organisation.
- Repository methods stay behind ports so application use cases and HTTP routes can enforce
  tenant authorization and limits (such as max 5 organisations per user) in follow-up issues without
  touching SQL or Drizzle directly.
