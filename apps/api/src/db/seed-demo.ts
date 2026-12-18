import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from '../shared/env.js';
import { describeDatabaseError } from './connection-error.js';
import { assertSafeNonProductionDatabase } from './env-guard.js';

export interface DemoSeedOptions {
  databaseUrl: string;
  nodeEnv: string | undefined;
  dbEnv: string | undefined;
  allowedRemoteHost?: string | undefined;
}

/**
 * Guards and runs the demo data seed. Business tables land in B2+, so today this verifies the
 * target database is marked `dev` or `staging` and is on a local host (unless
 * `ALIAS_SEED_ALLOWED_HOST` matches the remote hostname exactly), then reports that no demo rows
 * are defined yet.
 */
export async function runDemoSeed(options: DemoSeedOptions): Promise<void> {
  assertSafeNonProductionDatabase({
    databaseUrl: options.databaseUrl,
    nodeEnv: options.nodeEnv,
    dbEnv: options.dbEnv,
    command: 'db:seed:demo',
    requireLocalHost: true,
    allowedRemoteHost: options.allowedRemoteHost,
  });
}

async function main() {
  const env = loadEnv();
  await runDemoSeed({
    databaseUrl: env.databaseUrlDirect ?? env.databaseUrl,
    nodeEnv: process.env.NODE_ENV ?? env.nodeEnv,
    dbEnv: process.env.ALIAS_DB_ENV ?? env.dbEnv,
    allowedRemoteHost: process.env.ALIAS_SEED_ALLOWED_HOST,
  });
  console.log('Demo seed guard passed (no demo tables to seed yet; business tables land in B2+).');
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  main().catch((error) => {
    console.error(`Demo seed failed: ${describeDatabaseError(error, process.env.DATABASE_URL)}`);
    process.exit(1);
  });
}
