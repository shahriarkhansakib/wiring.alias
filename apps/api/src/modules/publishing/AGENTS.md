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
- Stores campaign insights (`campaign_insights`) with staff-only `findings` and `recommendations`
  separated from client-visible `summary` (D14).

## How it works

- `domain/types.ts` and `domain/ports.ts`: pure types, `calculateEngagementRate`,
  `isAllowedPostImageUrl`, and `PublishingRepositoryPort`.
- `infrastructure/schema.ts`: Drizzle schema for all 6 tables, all carrying `organisation_id uuid
  not null references organisations(id) on delete restrict` (indexed).
- `infrastructure/publishing-repository.ts`: Drizzle repository using `resolveExecutor(db, tx)` and
  mapping Postgres unique violations (`23505`) to `ConflictError` (`409`).
- `index.ts`: public entry point for the module.

## Why

- Keeps simulated publishing and analytics deterministic and server-side with zero real Meta/LLM
  calls.
- Enforces tenant isolation (`organisation_id`), approval gating, and D14 insight redaction at the
  boundary.
- Split across PR 1 (schema + migration + repositories), PR 2 (use cases + OpenAPI routes + tests),
  and PR 3 (web integration).
