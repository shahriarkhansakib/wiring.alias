import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describeDatabaseError } from './connection-error.js';
import { isProductionLikeDatabaseUrl } from './env-guard.js';
import { runMigrations } from './migrate.js';

export interface DeployMigrationEnv {
  vercelEnv?: string;
  databaseUrl?: string;
  databaseUrlDirect?: string;
  dbEnv?: string;
}

export type DeployMigrationDecision =
  | { action: 'migrate'; databaseUrl: string }
  | { action: 'skip'; reason: string };

/**
 * Decides whether a Vercel build should run database migrations.
 *
 * Only `VERCEL_ENV=production` runs migrations automatically, using `DATABASE_URL_DIRECT`.
 * Preview builds never migrate production and fail loudly if misconfigured with a production URL.
 */
export function decideDeployMigration(env: DeployMigrationEnv): DeployMigrationDecision {
  const vercelEnv = env.vercelEnv?.trim();

  if (vercelEnv === 'production') {
    const directUrl = env.databaseUrlDirect?.trim();
    if (!directUrl) {
      throw new Error('Cannot run production deploy migrations: DATABASE_URL_DIRECT is missing.');
    }
    return { action: 'migrate', databaseUrl: directUrl };
  }

  if (vercelEnv === 'preview') {
    const dbEnv = env.dbEnv?.trim().toLowerCase();
    const hasProdUrl =
      (env.databaseUrlDirect && isProductionLikeDatabaseUrl(env.databaseUrlDirect)) ||
      (env.databaseUrl && isProductionLikeDatabaseUrl(env.databaseUrl));

    if (dbEnv === 'production' || hasProdUrl) {
      throw new Error('Refusing to run preview deploy against a production database.');
    }

    return {
      action: 'skip',
      reason:
        'VERCEL_ENV=preview: skipping automatic migrations (never migrate production from a preview).',
    };
  }

  return {
    action: 'skip',
    reason: 'VERCEL_ENV is not set to production: skipping deploy migrations.',
  };
}

async function main() {
  const decision = decideDeployMigration({
    vercelEnv: process.env.VERCEL_ENV,
    databaseUrl: process.env.DATABASE_URL,
    databaseUrlDirect: process.env.DATABASE_URL_DIRECT,
    dbEnv: process.env.ALIAS_DB_ENV,
  });

  if (decision.action === 'skip') {
    console.log(decision.reason);
    return;
  }

  await runMigrations(decision.databaseUrl);
  console.log('Production deploy migrations and mandatory seed data completed.');
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  main().catch((error) => {
    console.error(
      `Deploy migration failed: ${describeDatabaseError(error, process.env.DATABASE_URL_DIRECT)}`,
    );
    process.exit(1);
  });
}
