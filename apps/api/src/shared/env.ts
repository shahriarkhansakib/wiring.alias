import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

function findEnvInParents(startDir: string | undefined): string | null {
  if (!startDir) {
    return null;
  }
  let current = startDir;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(current, '.env');
    if (fs.existsSync(candidate)) {
      return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return null;
}

function findRootEnvPath(startDir: string | undefined): string | null {
  return findEnvInParents(startDir) ?? findEnvInParents(process.cwd());
}

const optionalNonEmptyString = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

const booleanFlagSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0', ''])])
  .optional()
  .transform((value) => {
    if (typeof value === 'boolean') {
      return value;
    }
    if (value === 'true' || value === '1') {
      return true;
    }
    if (value === 'false' || value === '0') {
      return false;
    }
    return undefined;
  });

/** The `scheme://host[:port]` origin of an http(s) URL, or null if it is not one. */
function toHttpOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    ALIAS_DB_ENV: optionalNonEmptyString,
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_HOST: z.string().min(1).default('0.0.0.0'),
    DATABASE_URL: z
      .string('Missing: set it to your Postgres connection URL')
      .min(1, 'Missing: set it to your Postgres connection URL'),
    DATABASE_URL_DIRECT: optionalNonEmptyString,
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
    BETTER_AUTH_SECRET: z
      .string('Missing: set it to a random string of at least 32 characters')
      .min(32, 'Too short: use a random string of at least 32 characters'),
    // No defaults here: production must set these three (see requireProductionOrigins); other
    // environments fall back to LOCAL_WEB_ORIGIN in toAppEnvConfig.
    BETTER_AUTH_URL: optionalNonEmptyString.pipe(z.url().optional()),
    WEB_ORIGIN: optionalNonEmptyString.pipe(z.url().optional()),
    TRUSTED_ORIGINS: z
      .string()
      .optional()
      .transform((value, ctx) => {
        if (value === undefined) {
          return undefined;
        }
        const origins: string[] = [];
        let invalid = false;
        const entries = value
          .split(',')
          .map((entry) => entry.trim())
          .filter((entry) => entry.length > 0);
        for (const entry of entries) {
          if (/[*?]/.test(entry)) {
            ctx.addIssue({
              code: 'custom',
              input: entry,
              message: `Invalid entry "${entry}": wildcards are not supported; list each origin, such as https://pr-12.app.example.com`,
            });
            invalid = true;
            continue;
          }
          const origin = toHttpOrigin(entry);
          if (origin === null) {
            ctx.addIssue({
              code: 'custom',
              input: entry,
              message: `Invalid entry "${entry}": use a comma-separated list of http(s) origins, such as https://app.example.com`,
            });
            invalid = true;
            continue;
          }
          if (!origins.includes(origin)) {
            origins.push(origin);
          }
        }
        // null: already reported, and parsing fails, so requireProductionOrigins adds nothing.
        return invalid ? null : origins;
      }),
    SMTP_HOST: z.string().min(1).default('127.0.0.1'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(12025),
    SMTP_SECURE: booleanFlagSchema.transform((value) => value ?? false),
    SMTP_USER: optionalNonEmptyString,
    SMTP_PASS: optionalNonEmptyString,
    EMAIL_FROM: z.string().min(1).default('Alias <no-reply@alias.local>'),
    GOOGLE_CLIENT_ID: optionalNonEmptyString,
    GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
    AUTH_RATE_LIMIT_ENABLED: booleanFlagSchema,
    AUTH_REQUIRE_EMAIL_VERIFICATION: booleanFlagSchema,
    UPLOAD_STORAGE_DRIVER: z.enum(['local', 'r2']).optional(),
    UPLOAD_LOCAL_DIR: optionalNonEmptyString,
    R2_ACCOUNT_ID: optionalNonEmptyString,
    R2_ACCESS_KEY_ID: optionalNonEmptyString,
    R2_SECRET_ACCESS_KEY: optionalNonEmptyString,
    R2_BUCKET: optionalNonEmptyString,
    VERCEL_ENV: z.enum(['production', 'preview', 'development']).optional(),
    VERCEL_URL: optionalNonEmptyString,
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  // `when` runs this even when another variable failed, so the report lists every problem at once.
  .superRefine(requireProductionOrigins, { when: () => true });

/** Where the web app runs locally; the default for the three origin variables outside production. */
export const LOCAL_WEB_ORIGIN = 'http://localhost:3000';

/**
 * Resolves `https://<VERCEL_URL>` when running in a Vercel preview (`VERCEL_ENV === 'preview'`),
 * or null if unavailable or invalid. Wildcards are rejected.
 */
function resolveVercelPreviewOrigin(vercelEnv: unknown, vercelUrl: unknown): string | null {
  if (vercelEnv !== 'preview' || typeof vercelUrl !== 'string') {
    return null;
  }
  if (/[*?]/.test(vercelUrl)) {
    return null;
  }
  return toHttpOrigin(`https://${vercelUrl}`);
}

/**
 * In production, `WEB_ORIGIN`, `BETTER_AUTH_URL` and `TRUSTED_ORIGINS` must be set explicitly and
 * use https: a localhost default there starts the API, then fails every sign-in and state-changing
 * request with 403, which is hard to diagnose on a first deploy. In a Vercel preview
 * (`VERCEL_ENV === 'preview'` with a valid `VERCEL_URL`), unset origin variables default to
 * `https://<VERCEL_URL>`.
 */
function requireProductionOrigins(
  data: {
    NODE_ENV?: unknown;
    BETTER_AUTH_URL?: unknown;
    WEB_ORIGIN?: unknown;
    TRUSTED_ORIGINS?: unknown;
    VERCEL_ENV?: unknown;
    VERCEL_URL?: unknown;
  },
  ctx: z.RefinementCtx,
): void {
  if (data.NODE_ENV !== 'production') {
    return;
  }
  const previewOrigin = resolveVercelPreviewOrigin(data.VERCEL_ENV, data.VERCEL_URL);
  for (const key of ['WEB_ORIGIN', 'BETTER_AUTH_URL'] as const) {
    const value = data[key];
    if (value === undefined) {
      if (previewOrigin === null) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'Missing: required in production; set it to an https URL',
        });
      }
    } else if (typeof value === 'string' && isHttpOnlyUrl(value)) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: `Not https: "${value}"; production requires an https URL`,
      });
    }
  }
  const trusted = data.TRUSTED_ORIGINS;
  if (trusted === null) {
    return; // An invalid entry was already reported.
  }
  if (trusted === undefined || (Array.isArray(trusted) && trusted.length === 0)) {
    if (previewOrigin === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['TRUSTED_ORIGINS'],
        message: 'Missing: required in production; list every deployed web origin (https)',
      });
    }
  } else if (Array.isArray(trusted)) {
    for (const origin of trusted) {
      if (typeof origin === 'string' && isHttpOnlyUrl(origin)) {
        ctx.addIssue({
          code: 'custom',
          path: ['TRUSTED_ORIGINS'],
          message: `Not https: "${origin}"; production requires https origins`,
        });
      }
    }
  }
}

/**
 * True for a parseable URL that is not https. An unparseable value is false: Zod has already
 * reported it as invalid, so it is not reported twice.
 */
function isHttpOnlyUrl(value: string): boolean {
  try {
    return new URL(value).protocol !== 'https:';
  } catch {
    return false;
  }
}

export interface AppEnvConfig {
  nodeEnv: 'development' | 'test' | 'production';
  dbEnv?: string;
  apiPort: number;
  apiHost: string;
  databaseUrl: string;
  databaseUrlDirect?: string;
  databasePoolMax: number;
  betterAuthSecret: string;
  betterAuthUrl: string;
  webOrigin: string;
  /**
   * Normalised `scheme://host[:port]` origins, without duplicates; never empty. Always includes
   * `webOrigin`.
   */
  trustedOrigins: string[];
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser?: string;
  smtpPass?: string;
  emailFrom: string;
  googleClientId?: string;
  googleClientSecret?: string;
  authRateLimitEnabled: boolean;
  requireEmailVerification: boolean;
  vercelEnv?: 'production' | 'preview' | 'development';
  uploadStorageDriver?: 'local' | 'r2';
  uploadLocalDir?: string;
  r2AccountId?: string;
  r2AccessKeyId?: string;
  r2SecretAccessKey?: string;
  r2Bucket?: string;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
}

export const ENV_HINT =
  'Copy .env.example to .env in the repository root and fill in the values, or set the variables in your shell.';

/**
 * Turns a failed env validation into a short, readable report: one line per missing or invalid
 * variable (Zod's `prettifyError`), followed by a hint. No stack trace.
 */
export function formatEnvError(error: z.ZodError): string {
  const count = error.issues.length;
  return [
    `Invalid environment configuration (${count} ${count === 1 ? 'problem' : 'problems'}):`,
    '',
    z.prettifyError(error),
    '',
    ENV_HINT,
  ].join('\n');
}

export type ParseEnvResult = { ok: true; config: AppEnvConfig } | { ok: false; message: string };

/** Validates a set of environment variables without reading files or exiting. */
export function parseEnv(source: Record<string, string | undefined>): ParseEnvResult {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    return { ok: false, message: formatEnvError(result.error) };
  }
  return { ok: true, config: toAppEnvConfig(result.data) };
}

function parseLoadedEnv(overrides?: Partial<NodeJS.ProcessEnv>): ParseEnvResult {
  const rootEnvPath = findRootEnvPath(import.meta.dirname);
  if (rootEnvPath) {
    dotenv.config({ path: rootEnvPath, override: false, quiet: true });
  }

  return parseEnv({
    ...process.env,
    ...overrides,
  });
}

/**
 * Loads the root `.env` (without overriding variables already set), validates the environment
 * and returns the config. On invalid configuration it throws an `Error` with the formatted report,
 * suitable for in-process servers (like Next.js Route Handlers) that must not call `process.exit`.
 */
export function resolveEnv(overrides?: Partial<NodeJS.ProcessEnv>): AppEnvConfig {
  const result = parseLoadedEnv(overrides);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.config;
}

/**
 * Loads the root `.env` (without overriding variables already set), validates the environment
 * and returns the config. On invalid configuration it prints the report to stderr and exits
 * with code 1.
 */
export function loadEnv(overrides?: Partial<NodeJS.ProcessEnv>): AppEnvConfig {
  const result = parseLoadedEnv(overrides);
  if (!result.ok) {
    process.stderr.write(`${result.message}\n`);
    process.exit(1);
  }
  return result.config;
}

function toAppEnvConfig(parsed: z.output<typeof EnvSchema>): AppEnvConfig {
  const previewOrigin =
    parsed.NODE_ENV === 'production'
      ? resolveVercelPreviewOrigin(parsed.VERCEL_ENV, parsed.VERCEL_URL)
      : null;
  const fallbackOrigin = previewOrigin ?? LOCAL_WEB_ORIGIN;

  // Production cannot reach LOCAL_WEB_ORIGIN: requireProductionOrigins rejects missing values
  // unless running in a Vercel preview with a valid VERCEL_URL.
  const webOrigin = new URL(parsed.WEB_ORIGIN ?? fallbackOrigin).origin;
  // The web app's own origin (and Vercel preview origin, when present) is trusted by definition.
  const trustedOrigins = [
    ...(parsed.TRUSTED_ORIGINS && parsed.TRUSTED_ORIGINS.length > 0
      ? parsed.TRUSTED_ORIGINS
      : [webOrigin]),
  ];
  if (!trustedOrigins.includes(webOrigin)) {
    trustedOrigins.push(webOrigin);
  }
  if (previewOrigin && !trustedOrigins.includes(previewOrigin)) {
    trustedOrigins.push(previewOrigin);
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    dbEnv: parsed.ALIAS_DB_ENV,
    apiPort: parsed.API_PORT,
    apiHost: parsed.API_HOST,
    databaseUrl: parsed.DATABASE_URL,
    databaseUrlDirect: parsed.DATABASE_URL_DIRECT,
    databasePoolMax: parsed.DATABASE_POOL_MAX,
    betterAuthSecret: parsed.BETTER_AUTH_SECRET,
    betterAuthUrl: parsed.BETTER_AUTH_URL ?? fallbackOrigin,
    webOrigin,
    trustedOrigins,
    smtpHost: parsed.SMTP_HOST,
    smtpPort: parsed.SMTP_PORT,
    smtpSecure: parsed.SMTP_SECURE,
    smtpUser: parsed.SMTP_USER,
    smtpPass: parsed.SMTP_PASS,
    emailFrom: parsed.EMAIL_FROM,
    googleClientId: parsed.GOOGLE_CLIENT_ID,
    googleClientSecret: parsed.GOOGLE_CLIENT_SECRET,
    authRateLimitEnabled: parsed.AUTH_RATE_LIMIT_ENABLED ?? parsed.NODE_ENV === 'production',
    requireEmailVerification: parsed.AUTH_REQUIRE_EMAIL_VERIFICATION ?? false,
    vercelEnv: parsed.VERCEL_ENV,
    uploadStorageDriver: parsed.UPLOAD_STORAGE_DRIVER,
    uploadLocalDir: parsed.UPLOAD_LOCAL_DIR,
    r2AccountId: parsed.R2_ACCOUNT_ID,
    r2AccessKeyId: parsed.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: parsed.R2_SECRET_ACCESS_KEY,
    r2Bucket: parsed.R2_BUCKET,
    logLevel: parsed.LOG_LEVEL,
  };
}
