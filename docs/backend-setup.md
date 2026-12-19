# Backend setup: Neon, Vercel and local Postgres

This guide walks through setting up the PostgreSQL database on Neon, configuring Vercel
environment variables per environment, and keeping preview and production data strictly separated.

> **Security rule:** Never commit `.env*` files (except `.env.example`) or paste real connection
> strings or secrets into issues, pull requests, or docs.

## 1. Create the Neon project

1. Sign in to the [Neon Console](https://console.neon.tech) and click **New Project**.
2. Choose:
   - **Project name:** `alias`
   - **Postgres version:** `18` (matches `postgres:18-alpine` in `docker-compose.yml` and CI)
   - **Region:** `AWS Asia Pacific (Singapore) — ap-southeast-1` (closest to Bangladesh)
3. Neon creates a default `main` branch and database (`neondb` or `alias`). Keep `main` as the
   **production** branch, and name (or rename) the production database with `prod` in it — for
   example `alias_prod` rather than Neon's default `neondb`. Having `prod` in the database name
   acts as a second line of defence so `apps/api/src/db/env-guard.ts` still blocks destructive and
   seed scripts even if a Neon endpoint hostname has no `prod` token.

## 2. Production database and preview branch strategy

Preview deployments must **never** share a database with production.

1. In the Neon Console, open **Branches** and create one shared long-lived `preview` branch from
   `main`.
2. Verify that the production and preview branches have **different** endpoints and credentials:

| Environment    | Neon branch | Pooled `DATABASE_URL` (example)                                                                                                  | Direct `DATABASE_URL_DIRECT` (example)                                                                                    |
| -------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Production** | `main`      | `postgresql://neondb_owner:REDACTED@ep-prod-example-123456-pooler.ap-southeast-1.aws.neon.tech/alias_prod?sslmode=require`       | `postgresql://neondb_owner:REDACTED@ep-prod-example-123456.ap-southeast-1.aws.neon.tech/alias_prod?sslmode=require`       |
| **Preview**    | `preview`   | `postgresql://neondb_owner:REDACTED@ep-preview-example-654321-pooler.ap-southeast-1.aws.neon.tech/alias_preview?sslmode=require` | `postgresql://neondb_owner:REDACTED@ep-preview-example-654321.ap-southeast-1.aws.neon.tech/alias_preview?sslmode=require` |

### Preview migration policy

- **One shared `preview` branch:** All PR preview deployments share the single `preview` Neon
  branch, and `pnpm db:migrate:deploy` intentionally skips migrations on `VERCEL_ENV=preview`.
- **One migration PR at a time:** At most one PR that adds or changes database migrations may be in
  flight at a time, because schema changes on `preview` affect every open PR preview.
- **Who migrates and when:** The **PR author** runs `pnpm db:migrate` locally against the `preview`
  branch's `DATABASE_URL_DIRECT` **before pushing a migration PR**, and coordinates with the team so
  no other migration PR is open concurrently.

## 3. Pooled vs direct URLs

Neon provides two connection strings for each branch:

- **`DATABASE_URL` (pooled, `-pooler` hostname):** Used by the API at runtime inside serverless
  functions (`apps/api`). Connection pooling prevents exhausting Postgres connections under
  concurrent Vercel invocations.
- **`DATABASE_URL_DIRECT` (direct / unpooled hostname):** Used by Drizzle migrations (`pnpm db:migrate`,
  `pnpm db:migrate:deploy`, `drizzle-kit`) because schema migrations and advisory locks require a
  direct session rather than PgBouncer transaction pooling.

## 4. Vercel environment variables per environment

Set these in **Vercel → Project → Settings → Environment Variables**. Email verification is turned
off at launch (B1.5), so no SMTP provider is required yet. Self-service password reset screens are
not built at launch; a locked-out user is reset by a super admin. Google OAuth (`GOOGLE_CLIENT_ID` /
`GOOGLE_CLIENT_SECRET`) is optional.

| Variable                          | Production                                      | Preview                                         | Local development (`.env`)                      |
| --------------------------------- | ----------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| `NODE_ENV`                        | `production` _(set by Vercel)_                  | `production` _(set by Vercel)_                  | `development`                                   |
| `ALIAS_DB_ENV`                    | _(unset, or `production`)_                      | `staging`                                       | `dev`                                           |
| `DATABASE_URL`                    | Neon `main` **pooled** URL                      | Neon `preview` **pooled** URL                   | `postgresql://alias:alias@localhost:5433/alias` |
| `DATABASE_URL_DIRECT`             | Neon `main` **direct** URL                      | Neon `preview` **direct** URL                   | `postgresql://alias:alias@localhost:5433/alias` |
| `DATABASE_POOL_MAX`               | _(optional, default `5`)_                       | _(optional, default `5`)_                       | _(optional, default `5`)_                       |
| `BETTER_AUTH_SECRET`              | Random 32+ char secret (`openssl rand -hex 32`) | Distinct random 32+ char secret                 | Any 32+ char local string                       |
| `BETTER_AUTH_URL`                 | `https://app.example.com`                       | _(optional; defaults to `https://$VERCEL_URL`)_ | `http://localhost:3000`                         |
| `WEB_ORIGIN`                      | `https://app.example.com`                       | _(optional; defaults to `https://$VERCEL_URL`)_ | `http://localhost:3000`                         |
| `TRUSTED_ORIGINS`                 | `https://app.example.com`                       | _(optional; defaults to `https://$VERCEL_URL`)_ | `http://localhost:3000`                         |
| `AUTH_RATE_LIMIT_ENABLED`         | `true`                                          | `true`                                          | `false`                                         |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | `false` _(default at launch)_                   | `false` _(default at launch)_                   | `false` _(default at launch)_                   |
| `LOG_LEVEL`                       | `info`                                          | `info`                                          | `info`                                          |
| `GOOGLE_CLIENT_ID`                | _(optional)_                                    | _(optional)_                                    | _(optional)_                                    |
| `GOOGLE_CLIENT_SECRET`            | _(optional)_                                    | _(optional)_                                    | _(optional)_                                    |

> **Note:** In `apps/api/src/shared/env.ts`, `BETTER_AUTH_URL`, `WEB_ORIGIN`, and `TRUSTED_ORIGINS`
> are **required** whenever `NODE_ENV=production` (which Vercel sets for both Production and
> Preview builds), except in Vercel Preview deployments (`VERCEL_ENV=preview` with a valid
> `VERCEL_URL`) where unset origins default to `https://<VERCEL_URL>`. `TRUSTED_ORIGINS` rejects `*`
> or `?` wildcards.

## 5. Migrate on production deploy

In **Vercel → Project → Settings → Build & Deployment**, set the **Root Directory** to `apps/web`
and the **Build Command** to:

```sh
cd ../.. && pnpm db:migrate:deploy && pnpm build
```

Because the Vercel project's Root Directory is `apps/web` while `db:migrate:deploy` is defined in
the repository root's `package.json`, the build command changes to the repository root first.

How `pnpm db:migrate:deploy` (`apps/api/src/db/migrate-on-deploy.ts`) behaves:

1. **Production (`VERCEL_ENV=production`):** Requires `DATABASE_URL_DIRECT` and runs
   `runMigrations(DATABASE_URL_DIRECT)` (pending Drizzle migrations + idempotent mandatory seeds)
   before `pnpm build`. If `DATABASE_URL_DIRECT` is missing, the deploy fails immediately and names
   `DATABASE_URL_DIRECT`.
2. **Preview (`VERCEL_ENV=preview`):** Skips automatic migrations so a preview deploy **never**
   migrates the production database. It also refuses to proceed if `ALIAS_DB_ENV=production` or if
   `DATABASE_URL` / `DATABASE_URL_DIRECT` looks like a production URL.
   Per the [preview migration policy](#preview-migration-policy), the **PR author** runs
   `pnpm db:migrate` locally with the `preview` branch's `DATABASE_URL_DIRECT` in their shell
   **before pushing a migration PR**, with at most one migration PR in flight at a time.

## 6. Database safety guard (`ALIAS_DB_ENV`)

Destructive scripts (`pnpm db:reset`, `pnpm db:reset:schema`) and seed scripts (`seed-e2e` run by
`pnpm test:e2e`, and `pnpm db:seed:demo`) are protected by `apps/api/src/db/env-guard.ts`. They
refuse to run unless:

1. `NODE_ENV` is not `production`.
2. `ALIAS_DB_ENV` is explicitly set to `dev` or `staging`.
3. `DATABASE_URL` (and `DATABASE_URL_DIRECT`) does not contain production tokens (`prod`,
   `production`, `live`) in its hostname or database name.
4. The host is on this machine (`localhost`, `127.0.0.1`, or `::1`):
   - `pnpm db:reset` and `seed-e2e` (`pnpm test:e2e`) **always** require a local host.
   - `pnpm db:seed:demo` requires a local host by default, and only allows a remote host when
     `ALIAS_SEED_ALLOWED_HOST` is set in the shell to the **exact** database hostname. **Never set
     `ALIAS_SEED_ALLOWED_HOST` in Vercel** or leave it in `.env`.

## 7. Checklist: setting up a preview environment from scratch

1. Create the Neon project (`alias`, Postgres 18) and create the shared `preview` branch from `main`.
2. Copy the `preview` branch's **pooled** connection string to Vercel **Preview** `DATABASE_URL`,
   and its **direct** connection string to Vercel **Preview** `DATABASE_URL_DIRECT`.
3. Set Vercel **Preview** `ALIAS_DB_ENV=staging`, plus `BETTER_AUTH_SECRET` (and optionally
   `BETTER_AUTH_URL`, `WEB_ORIGIN`, and `TRUSTED_ORIGINS` if using a custom preview domain).
4. Confirm none of the Preview database URLs match the Production `main` branch endpoint.
5. Push a PR branch and confirm the Vercel preview deploys cleanly without touching `main`.

## 8. First super admin (`bootstrap:admin`) and staff invites

1. Register the first user account through `/sign-up` (email verification is off at launch by
   default, so sign-up creates the account immediately; if `AUTH_REQUIRE_EMAIL_VERIFICATION=true`,
   verify the email first).
2. From your machine, with `DATABASE_URL` and `BETTER_AUTH_SECRET` pointing at the target
   environment, promote that user to `super_admin`:

   ```sh
   pnpm bootstrap:admin -- --email founder@example.com
   ```

   This command runs only from the CLI (never over HTTP) and enforces at most one active
   `super_admin` (`uq_platform_role_assignments_single_active_super_admin`).
3. Sign in at `/sign-in` and open `/admin`. In production (or whenever platform 2FA is required),
   you will be prompted to set up TOTP two-factor authentication before accessing admin features.
4. Additional staff (`platform_admin`) join only through single-use, expiring invite links created
   by the `super_admin` on `/admin/staff` (never matched by email).

## 9. Hosting and support notes

- **Client IP and auth rate limits (`x-real-ip`):** `apps/api/src/modules/authn/infrastructure/client-ip.ts`
  resolves the visitor's IP **solely from `x-real-ip`**. That header is trusted **only because
  Vercel's edge sets and overwrites it** on every request. On any other host (without a trusted
  reverse proxy that strips and sets `x-real-ip`), callers can forge `x-real-ip` and bypass auth
  rate limits.
- **Google sign-in when email verification is off:** With `AUTH_REQUIRE_EMAIL_VERIFICATION=false`
  (the launch default), local email/password accounts are unverified. Better Auth enforces
  `requireLocalEmailVerified: true` (`apps/api/src/modules/authn/infrastructure/better-auth.ts`) so
  an unverified local account cannot be silently linked to Google. If someone tries to sign in with
  Google using an email already registered by password, sign-in is **refused** and redirects to
  `/sign-in` with a **generic error message**. Support should instruct the user to sign in with
  their email and password instead (or have a `super_admin` reset their password if they are locked
  out).
