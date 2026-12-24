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

## 2. Two database modes: local and production

There are only two databases:

| Mode           | Database                               | Used by                                    |
| -------------- | -------------------------------------- | ------------------------------------------ |
| **Local**      | Docker Postgres (`pnpm dev:services`)  | Every developer and agent, for all testing |
| **Production** | Neon `main` branch (e.g. `alias_prod`) | The Vercel **Production** deployment only  |

**Preview deployments have no database.** Vercel Preview gets no `DATABASE_URL`,
`DATABASE_URL_DIRECT` or auth variables, so `/api/*` and sign-in are expected to fail on preview
URLs. Use a preview only to look at pages that need no sign-in, and test everything else locally.
A preview must **never** be given the production database.

### Migrations

- Test a migration locally with `pnpm db:migrate`. Merging to `main` applies it to production during
  the deploy (section 5).
- **One migration PR at a time:** two open PRs that both generate a migration collide in the Drizzle
  journal. The later one merges `main` and generates its migration again.

## 3. Pooled vs direct URLs

Neon provides two connection strings:

- **`DATABASE_URL` (pooled, `-pooler` hostname):** Used by the API at runtime inside serverless
  functions (`apps/api`). Connection pooling prevents exhausting Postgres connections under
  concurrent Vercel invocations.
- **`DATABASE_URL_DIRECT` (direct / unpooled hostname):** Used by Drizzle migrations (`pnpm db:migrate`,
  `pnpm db:migrate:deploy`, `drizzle-kit`) because schema migrations and advisory locks require a
  direct session rather than PgBouncer transaction pooling.

## 4. Vercel environment variables per environment

Set these in **Vercel → Project → Settings → Environment Variables**, for the **Production**
environment only (untick Preview and Development). Email verification is turned off at launch
(B1.5), so no SMTP provider is required yet. Self-service password reset screens are not built at
launch; a locked-out user is reset by a super admin. Google OAuth (`GOOGLE_CLIENT_ID` /
`GOOGLE_CLIENT_SECRET`) is optional.

| Variable                          | Production                                      | Local development (`.env`)                      |
| --------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| `NODE_ENV`                        | `production` _(set by Vercel)_                  | `development`                                   |
| `ALIAS_DB_ENV`                    | _(unset, or `production`)_                      | `dev`                                           |
| `DATABASE_URL`                    | Neon `main` **pooled** URL                      | `postgresql://alias:alias@localhost:5433/alias` |
| `DATABASE_URL_DIRECT`             | Neon `main` **direct** URL                      | `postgresql://alias:alias@localhost:5433/alias` |
| `DATABASE_POOL_MAX`               | _(optional, default `5`)_                       | _(optional, default `5`)_                       |
| `BETTER_AUTH_SECRET`              | Random 32+ char secret (`openssl rand -hex 32`) | Any 32+ char local string                       |
| `BETTER_AUTH_URL`                 | `https://app.example.com`                       | `http://localhost:3000`                         |
| `WEB_ORIGIN`                      | `https://app.example.com`                       | `http://localhost:3000`                         |
| `TRUSTED_ORIGINS`                 | `https://app.example.com`                       | `http://localhost:3000`                         |
| `AUTH_RATE_LIMIT_ENABLED`         | `true`                                          | `false`                                         |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | `false` _(default at launch)_                   | `false` _(default at launch)_                   |
| `LOG_LEVEL`                       | `info`                                          | `info`                                          |
| `GOOGLE_CLIENT_ID`                | _(optional)_                                    | _(optional)_                                    |
| `GOOGLE_CLIENT_SECRET`            | _(optional)_                                    | _(optional)_                                    |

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

## 7. Checklist: keeping preview away from production

1. In **Vercel → Project → Settings → Environment Variables**, confirm that `DATABASE_URL`,
   `DATABASE_URL_DIRECT` and `BETTER_AUTH_SECRET` are set for **Production** only.
2. Push a PR branch and confirm that the preview builds, and that `/api/health` on the preview URL
   does not report a connected database.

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

## 10. Demo data seed (`pnpm db:seed:demo`)

`pnpm db:seed:demo` (`apps/api/src/db/seed-demo.ts`) idempotently seeds the nine fictional
Bangladeshi demo client organisations, their `@demo.alias.local` owners and members, and campaigns
across a spread of stages through the real application services (Better Auth sign-up, tenancy, and
campaigns).

- **First run on a fresh clone:** build the shared contracts once, or the command stops with
  `Cannot find module .../@alias/contracts/dist/index.js`: `pnpm --filter @alias/contracts build`.
- **Local Postgres:** pass `DEMO_SEED_PASSWORD` (at least 8 characters) in your shell or `.env`:

  ```sh
  DEMO_SEED_PASSWORD=your-local-demo-password pnpm db:seed:demo
  ```

- **Remote staging branch:** set `ALIAS_DB_ENV=staging`, `ALIAS_SEED_ALLOWED_HOST` to the exact
  database hostname, and `DEMO_SEED_PASSWORD` in your shell:

  ```sh
  ALIAS_DB_ENV=staging ALIAS_SEED_ALLOWED_HOST=ep-staging-123.ap-southeast-1.aws.neon.tech DEMO_SEED_PASSWORD=your-staging-demo-password pnpm db:seed:demo
  ```

- **Idempotent:** running the command a second time creates nothing and prints `nothing to do`.
- **Security rules:** `DEMO_SEED_PASSWORD` is never committed to the repository and the script
  refuses to run without it. The seed never creates `super_admin`, `platform_admin`, or any other
  staff account, and refuses production-looking URLs or non-local hosts without an exact
  `ALIAS_SEED_ALLOWED_HOST` match.

## 10. Cloudflare R2 setup for uploaded creative images

Uploaded ad images (`POST /api/v1/organisations/{id}/media`) are served through the API
(`GET /api/v1/organisations/{id}/media/{mediaId}`) from a **private** Cloudflare R2 bucket. Local
development, CI, and local `next start` (`VERCEL_ENV` unset) use a gitignored folder on disk
(`.local-uploads/`) and need no Cloudflare account.

When `VERCEL_ENV=production`, the app **never** falls back to disk. If any `R2_*` variable is
missing (or `UPLOAD_STORAGE_DRIVER=local`), only the media upload/read routes return `503` (logging
one clear error line naming the missing variables); sign-in and all other routes keep working.

### Click-by-click setup for Production

1. Open the [Cloudflare Dashboard](https://dash.cloudflare.com/) and select your account.
2. In the left sidebar, click **R2 Object Storage**.
3. Copy your **Account ID** from the right sidebar → save for `R2_ACCOUNT_ID`.
4. Click **Create bucket**:
   - Name: e.g. `alias-creative-media-prod`
   - Location: **Automatic** (or Asia-Pacific nearest to Bangladesh)
   - Keep **Public access** **disabled** (images are served privately through the API).
   - Save the bucket name for `R2_BUCKET`.
5. Go back to **R2 Object Storage → Manage R2 API Tokens → Create API token**:
   - Permissions: **Object Read & Write**
   - Specify bucket(s): select **only** `alias-creative-media-prod`
   - Create the token and copy:
     - **Access Key ID** → `R2_ACCESS_KEY_ID`
     - **Secret Access Key** → `R2_SECRET_ACCESS_KEY`
6. In **Vercel → Project → Settings → Environment Variables** (**Production**), add:
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET`
   - `UPLOAD_STORAGE_DRIVER=r2` _(optional on Vercel Production, explicit is clearer)_
7. **Redeploy** Production.
8. Verify once against the real bucket: sign in as staff, upload a small PNG via
   `POST /api/v1/organisations/{id}/media`, and confirm `GET` on the returned `media.url` serves
   the exact PNG bytes with `X-Content-Type-Options: nosniff`.

> **Preview & local development:** Leave `R2_*` unset (or use a separate non-production bucket) so
> preview and local tests never write into the production bucket.
