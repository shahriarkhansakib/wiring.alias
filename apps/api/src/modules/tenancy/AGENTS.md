# AGENTS.md — modules/tenancy

Client organisations, memberships, and brands. Read `apps/api/AGENTS.md` first.

## What it does

Stores the core multi-tenant ownership model for client workspaces:

- `organisations`: client organisations created by users.
- `organisation_members`: memberships linking users to organisations as `owner` or `member`.
- `brands`: brands belonging to an organisation.

No HTTP routes or application use cases live here yet (schema, ports, and Drizzle repositories
only in B2.1).

## How it works

**Wiring.** `index.ts` exports `createTenancyInfrastructure(db)`, which `src/composition/container.ts`
calls to expose `organisationRepository`, `organisationMemberRepository`, and `brandRepository`.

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
