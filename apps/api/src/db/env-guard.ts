/**
 * Safety guards for destructive database scripts (`db:reset`, `db:reset:schema`) and database
 * seed scripts (`seed-e2e`, `db:seed:demo`). Every such command must target a database explicitly
 * marked `dev` or `staging` via `ALIAS_DB_ENV` and must never point at a production-looking URL.
 */

export const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export const ALLOWED_DESTRUCTIVE_DB_ENVS = new Set(['dev', 'staging']);

const PRODUCTION_NAME_PATTERN = /(^|[-_./])(prod|production|live)([-_./]|$)/i;

/**
 * Returns true when the URL's hostname or database name looks like a production database
 * (contains a `prod`, `production`, or `live` token).
 */
export function isProductionLikeDatabaseUrl(databaseUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    return false;
  }
  return PRODUCTION_NAME_PATTERN.test(url.hostname) || PRODUCTION_NAME_PATTERN.test(url.pathname);
}

export interface NonProductionDatabaseGuardOptions {
  databaseUrl: string;
  nodeEnv: string | undefined;
  dbEnv: string | undefined;
  command: string;
  requireLocalHost?: boolean;
  allowedRemoteHost?: string | undefined;
}

/**
 * Throws unless `NODE_ENV` is not `production`, `DATABASE_URL` is a valid PostgreSQL URL that
 * does not look like production, `ALIAS_DB_ENV` is `"dev"` or `"staging"`, and (when
 * `requireLocalHost` is true) the host is on this machine or matches `allowedRemoteHost` exactly.
 */
export function assertSafeNonProductionDatabase(options: NonProductionDatabaseGuardOptions): void {
  const {
    databaseUrl,
    nodeEnv,
    dbEnv,
    command,
    requireLocalHost = false,
    allowedRemoteHost,
  } = options;

  if (nodeEnv === 'production') {
    throw new Error(`Refusing ${command} when NODE_ENV=production`);
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(`Refusing ${command}: DATABASE_URL is not a valid URL`);
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(`Refusing ${command}: DATABASE_URL is not a valid URL`);
  }

  const hostname = parsed.hostname.toLowerCase();

  if (isProductionLikeDatabaseUrl(databaseUrl)) {
    throw new Error(
      `Refusing ${command}: DATABASE_URL looks like a production database ("${hostname}${parsed.pathname}").`,
    );
  }

  const normalizedDbEnv = dbEnv?.trim().toLowerCase();
  if (!normalizedDbEnv || !ALLOWED_DESTRUCTIVE_DB_ENVS.has(normalizedDbEnv)) {
    throw new Error(
      `Refusing ${command}: ALIAS_DB_ENV must be "dev" or "staging" (got ${
        normalizedDbEnv ? `"${dbEnv?.trim()}"` : 'unset'
      }).`,
    );
  }

  if (requireLocalHost && !ALLOWED_LOCAL_HOSTS.has(hostname)) {
    const normalizedAllowedHost = allowedRemoteHost?.trim().toLowerCase();
    if (!normalizedAllowedHost || normalizedAllowedHost !== hostname) {
      const mismatchNote =
        allowedRemoteHost !== undefined
          ? ` ALIAS_SEED_ALLOWED_HOST did not match "${hostname}".`
          : '';
      throw new Error(
        `Refusing ${command} against non-local database host "${hostname}". Allowed hosts: localhost, 127.0.0.1, ::1.${mismatchNote}`,
      );
    }
  }
}
