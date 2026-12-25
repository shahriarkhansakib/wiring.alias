# AGENTS.md: packages/contracts

Pure Zod v4 schemas and the TypeScript types inferred from them (`@alias/contracts`). Read the
root `AGENTS.md` first.

## What it does

Defines what the API (`apps/api`) and the web app (`apps/web`) send each other. Today:

- `src/money.ts`: `BdtAmountSchema` (an amount in poisha: a whole, non-negative, safe integer;
  1 BDT = 100 poisha), its type `BdtAmount`, and `formatBdt(amount)` for display.
- `src/approval-status.ts`: `ApprovalStatusSchema` (`draft`, `staff_review`, `client_review`,
  `changes_requested`, `approved`: staff approve first, then the client) and `ApprovalSideSchema` (`staff`, `client`).
- `src/message-author.ts`: `MessageAuthorSchema` (`client`, `ai`, `staff`, `system`) and
  `MessageAuthor`.

- `src/ids-and-times.ts`: `EntityIdSchema` (a non-empty string), `IsoDateTimeSchema` (ISO 8601
  **with an offset**, `Z` or `±hh:mm`; a time without one is rejected) and `NonBlankTextSchema`.
- One file per API area: `tenancy.ts`, `campaigns-api.ts`, `conversations-api.ts`, `facts-api.ts`,
  `briefs-api.ts`, `plans-api.ts`, `creatives-api.ts` and `publishing-api.ts`: requests, responses
  and the DTOs in them.
- Small shapes several areas share: `run.ts` (stages and the four campaign steps), `conversation.ts`
  (channels and states), `message.ts`, `brief.ts` (`AudienceSchema`), `budget-plan.ts`
  (`PlacementSchema`), `creative.ts` and `creative-board.ts` (enums), `knowledge-fact.ts` and
  `client-facts.ts`.
- API contracts for the real backend ([ADR 0002](../../docs/adr/0002-real-backend.md)), copied
  unchanged from the `alias` repo at commit `b158c95` (the `customer.ts` stub there was
  skipped): `auth.ts` (`AuthenticatedUserSchema`, `MeResponseSchema`), `access.ts` (principal
  type, platform role, access context), `errors.ts` (`ErrorCodeSchema` and the error envelope;
  `PROXY_MISCONFIGURED` is a code the backend's web proxy sends), `pagination.ts`
  (`PaginationQuerySchema`, `createPaginatedResponseSchema`), `health.ts` (the `GET /health`
  bodies) and `platform.ts` (platform admin status, list, provisioning and security settings).
  They use `z.uuid()` and `z.email()` rather than `EntityIdSchema`, as in the source. Each has
  tests next to it (`auth-access.test.ts` covers `auth.ts` and `access.ts`).

Rules that span fields live in the schema as `.refine`s, so bad data fails at the boundary: a staff
message names its staff member; clicks never exceed impressions. Everything is re-exported from `src/index.ts`.

## How it works

- `pnpm --filter @alias/contracts build` compiles `src/` to `dist/` with `tsc`
  (`tsconfig.build.json`, which leaves out tests). Consumers import `@alias/contracts`, which
  resolves to `dist/index.js`. Turborepo builds it before anything that depends on it.
- `typecheck` (`tsconfig.json`) checks the source and the tests.
- Tests sit next to the code (`src/money.test.ts`) and run with Vitest: `pnpm test:unit`.
- Local imports use the `.js` suffix (`./money.js`), as Node's ES modules require.

## Rules

- No dependency other than `zod`; no I/O, framework imports or app logic. `pnpm lint:arch`
  rejects any other import in `src/` (tests may import `vitest`).
- Name the schema `<Name>Schema` and export its inferred type as `<Name>` right after it.
- `.describe()` on every field whose meaning is not obvious.
- Money is an integer in poisha, never a float.
- Times use `IsoDateTimeSchema`; ids use `EntityIdSchema`. Display text uses `NonBlankTextSchema`.
- A field that can be unknown is `.nullable()` (always present, sometimes `null`), not optional,
  so every record has the same keys.
- A contract change updates every use case, API client, screen and test that uses it, in the
  same pull request.

## Why

Schemas first means the API and the screens agree on one shape, checked
at run time and at compile time, and the types can move into the main Alias app unchanged.

`formatBdt` is hand-written rather than `Intl.NumberFormat` because `Intl`'s output depends on each
runtime's locale data: Node 22 prints `BDT 1,250.00` for `en-BD`, and browsers can differ from
Node, which would break server rendering and tests. The integer version always prints
`৳1,250.00`, with Bangladeshi lakh and crore grouping for large amounts (`৳1,23,45,678.90`).
