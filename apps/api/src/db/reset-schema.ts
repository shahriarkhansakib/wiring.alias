import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from '../shared/env.js';
import { createDatabase } from './client.js';
import { describeDatabaseError } from './connection-error.js';
import { assertSafeNonProductionDatabase } from './env-guard.js';
import { seedMandatoryData } from './mandatory-seeds.js';
import { applyMigrations } from './migrate.js';

/** Throws unless the target is a non-production database marked dev or staging. */
export function assertSafeLocalReset(
  databaseUrl: string,
  nodeEnv: string | undefined,
  command = 'db:reset:schema',
  dbEnv?: string,
  requireLocalHost = true,
): void {
  assertSafeNonProductionDatabase({
    databaseUrl,
    nodeEnv,
    dbEnv,
    command,
    requireLocalHost,
  });
}

export async function resetLocalDatabase(databaseUrl: string): Promise<void> {
  const dbEnv = process.env.ALIAS_DB_ENV ?? (process.env.NODE_ENV === 'test' ? 'dev' : undefined);
  assertSafeLocalReset(databaseUrl, process.env.NODE_ENV, 'db:reset:schema', dbEnv, true);
  const database = createDatabase(databaseUrl, { queryTimeouts: 'none' });

  try {
    await database.pool.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
    await database.pool.query('DROP SCHEMA IF EXISTS public CASCADE');
    await database.pool.query('CREATE SCHEMA public');
    await applyMigrations(database.db);
    await seedMandatoryData(database.db);
  } finally {
    await database.close();
  }
}

async function main() {
  const env = loadEnv();
  const targetUrl = env.databaseUrlDirect ?? env.databaseUrl;
  const dbEnv = process.env.ALIAS_DB_ENV ?? env.dbEnv;
  assertSafeLocalReset(
    targetUrl,
    process.env.NODE_ENV ?? env.nodeEnv,
    'db:reset:schema',
    dbEnv,
    false,
  );
  const database = createDatabase(targetUrl, { queryTimeouts: 'none' });
  try {
    await database.pool.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
    await database.pool.query('DROP SCHEMA IF EXISTS public CASCADE');
    await database.pool.query('CREATE SCHEMA public');
    await applyMigrations(database.db);
    await seedMandatoryData(database.db);
  } finally {
    await database.close();
  }
  console.log('Schema reset, migrations and mandatory seed data completed.');
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  main().catch((error) => {
    console.error(`Schema reset failed: ${describeDatabaseError(error, process.env.DATABASE_URL)}`);
    process.exit(1);
  });
}
