import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENV_HINT, parseEnv, resolveEnv } from './env.js';

const VALID = {
  DATABASE_URL: 'postgresql://alias:alias@localhost:5432/alias',
  BETTER_AUTH_SECRET: 'a-test-secret-that-is-at-least-32-characters-long',
};

/** What production requires beyond VALID: the three https origins. */
const PRODUCTION_ORIGINS = {
  NODE_ENV: 'production',
  WEB_ORIGIN: 'https://app.example',
  BETTER_AUTH_URL: 'https://app.example',
  TRUSTED_ORIGINS: 'https://app.example',
};

function errorMessage(source: Record<string, string | undefined>): string {
  const result = parseEnv(source);
  if (result.ok) throw new Error('expected the environment to be invalid');
  return result.message;
}

describe('env validation', () => {
  describe('happy paths', () => {
    it('accepts the two required variables and applies defaults', () => {
      const result = parseEnv(VALID);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.config).toMatchObject({
        nodeEnv: 'development',
        apiPort: 4000,
        databaseUrl: VALID.DATABASE_URL,
        databasePoolMax: 5,
        webOrigin: 'http://localhost:3000',
        trustedOrigins: ['http://localhost:3000'],
        logLevel: 'info',
        authRateLimitEnabled: false,
        requireEmailVerification: false,
      });
    });

    it('reads every variable from the source', () => {
      const result = parseEnv({
        ...VALID,
        ...PRODUCTION_ORIGINS,
        API_PORT: '4100',
        DATABASE_URL_DIRECT: 'postgresql://alias:alias@localhost:5432/alias_direct',
        DATABASE_POOL_MAX: '12',
        ALIAS_DB_ENV: 'staging',
        TRUSTED_ORIGINS: 'https://app.example, https://b.example',
        AUTH_REQUIRE_EMAIL_VERIFICATION: 'true',
        LOG_LEVEL: 'warn',
      });
      expect(result.ok && result.config).toMatchObject({
        nodeEnv: 'production',
        apiPort: 4100,
        databaseUrlDirect: 'postgresql://alias:alias@localhost:5432/alias_direct',
        databasePoolMax: 12,
        dbEnv: 'staging',
        trustedOrigins: ['https://app.example', 'https://b.example'],
        logLevel: 'warn',
        authRateLimitEnabled: true,
        requireEmailVerification: true,
      });
    });

    it('loads production when WEB_ORIGIN, BETTER_AUTH_URL and TRUSTED_ORIGINS are https', () => {
      const result = parseEnv({
        ...VALID,
        ...PRODUCTION_ORIGINS,
        BETTER_AUTH_URL: 'https://app.example/api/auth',
      });
      expect(result.ok && result.config).toMatchObject({
        nodeEnv: 'production',
        webOrigin: 'https://app.example',
        betterAuthUrl: 'https://app.example/api/auth',
        trustedOrigins: ['https://app.example'],
      });
    });

    it('adds WEB_ORIGIN to trustedOrigins when TRUSTED_ORIGINS does not list it', () => {
      const result = parseEnv({
        ...VALID,
        ...PRODUCTION_ORIGINS,
        TRUSTED_ORIGINS: 'https://preview.example',
      });
      expect(result.ok && result.config.trustedOrigins).toEqual([
        'https://preview.example',
        'https://app.example',
      ]);
    });
    it('defaults origins from VERCEL_URL in Vercel preview deployments', () => {
      const result = parseEnv({
        ...VALID,
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'alias-git-feat-106.vercel.app',
      });
      expect(result.ok && result.config).toMatchObject({
        nodeEnv: 'production',
        webOrigin: 'https://alias-git-feat-106.vercel.app',
        betterAuthUrl: 'https://alias-git-feat-106.vercel.app',
        trustedOrigins: ['https://alias-git-feat-106.vercel.app'],
      });
    });

    it('resolveEnv returns validated config for valid overrides', () => {
      const config = resolveEnv(VALID);
      expect(config.databaseUrl).toBe(VALID.DATABASE_URL);
      expect(config.databasePoolMax).toBe(5);
    });
  });

  describe('edge cases', () => {
    it('treats empty optional variables as unset', () => {
      const result = parseEnv({
        ...VALID,
        GOOGLE_CLIENT_ID: '  ',
        SMTP_USER: '',
        DATABASE_URL_DIRECT: '  ',
        ALIAS_DB_ENV: '',
      });
      expect(result.ok && result.config.googleClientId).toBeUndefined();
      expect(result.ok && result.config.smtpUser).toBeUndefined();
      expect(result.ok && result.config.databaseUrlDirect).toBeUndefined();
      expect(result.ok && result.config.dbEnv).toBeUndefined();
    });

    it('falls back to WEB_ORIGIN when TRUSTED_ORIGINS has no entries', () => {
      const result = parseEnv({
        ...VALID,
        WEB_ORIGIN: 'https://app.example/x',
        TRUSTED_ORIGINS: ' , ',
      });
      expect(result.ok && result.config.trustedOrigins).toEqual(['https://app.example']);
    });

    it('does not duplicate WEB_ORIGIN when TRUSTED_ORIGINS already lists it', () => {
      const result = parseEnv({
        ...VALID,
        ...PRODUCTION_ORIGINS,
        TRUSTED_ORIGINS: 'https://preview.example, https://app.example/',
      });
      expect(result.ok && result.config.trustedOrigins).toEqual([
        'https://preview.example',
        'https://app.example',
      ]);
    });

    it.each(['development', 'test'])(
      'uses the localhost defaults in %s when the three origin variables are unset',
      (nodeEnv) => {
        const result = parseEnv({ ...VALID, NODE_ENV: nodeEnv });
        expect(result.ok && result.config).toMatchObject({
          webOrigin: 'http://localhost:3000',
          betterAuthUrl: 'http://localhost:3000',
          trustedOrigins: ['http://localhost:3000'],
        });
      },
    );

    it('normalises TRUSTED_ORIGINS entries to origins and drops duplicates', () => {
      const result = parseEnv({
        ...VALID,
        TRUSTED_ORIGINS:
          'http://localhost:3000/some/path, HTTPS://App.Example, https://app.example/',
      });
      expect(result.ok && result.config.trustedOrigins).toEqual([
        'http://localhost:3000',
        'https://app.example',
      ]);
    });

    it('uses the singular "problem" for a single issue', () => {
      expect(errorMessage({ ...VALID, DATABASE_URL: undefined })).toMatch(
        /^Invalid environment configuration \(1 problem\):/,
      );
    });

    it.each([
      ['1', true],
      ['true', true],
      ['0', false],
      ['false', false],
      ['', false],
    ])('parses AUTH_REQUIRE_EMAIL_VERIFICATION=%s as %s', (raw, expected) => {
      const result = parseEnv({ ...VALID, AUTH_REQUIRE_EMAIL_VERIFICATION: raw });
      expect(result.ok && result.config.requireEmailVerification).toBe(expected);
    });
  });

  describe('error cases', () => {
    it('lists every missing required variable with a hint', () => {
      const message = errorMessage({});
      expect(message).toBe(
        [
          'Invalid environment configuration (2 problems):',
          '',
          '✖ Missing: set it to your Postgres connection URL',
          '  → at DATABASE_URL',
          '✖ Missing: set it to a random string of at least 32 characters',
          '  → at BETTER_AUTH_SECRET',
          '',
          ENV_HINT,
        ].join('\n'),
      );
    });

    it('names each invalid variable', () => {
      const message = errorMessage({
        ...VALID,
        BETTER_AUTH_SECRET: 'short',
        API_PORT: 'eighty',
        NODE_ENV: 'staging',
        BETTER_AUTH_URL: 'not a url',
      });
      expect(message).toContain('(4 problems)');
      for (const name of ['BETTER_AUTH_SECRET', 'API_PORT', 'NODE_ENV', 'BETTER_AUTH_URL']) {
        expect(message).toContain(`→ at ${name}`);
      }
      expect(message).toContain('Too short: use a random string of at least 32 characters');
    });

    it('names TRUSTED_ORIGINS and the bad entry when an entry is not an http(s) origin', () => {
      const message = errorMessage({
        ...VALID,
        TRUSTED_ORIGINS: 'https://app.example, not a url, localhost:3000',
      });
      expect(message).toContain('(2 problems)');
      expect(message).toContain('Invalid entry "not a url"');
      expect(message).toContain('Invalid entry "localhost:3000"');
      expect(message).toContain('→ at TRUSTED_ORIGINS');
      expect(message).not.toContain('"https://app.example"');
    });

    it.each(['https://*.vercel.app', 'https://pr-?.vercel.app'])(
      'rejects the wildcard TRUSTED_ORIGINS entry "%s" instead of matching it literally',
      (entry) => {
        const message = errorMessage({
          ...VALID,
          TRUSTED_ORIGINS: `http://localhost:3000, ${entry}`,
        });
        expect(message).toContain('(1 problem)');
        expect(message).toContain(`Invalid entry "${entry}": wildcards are not supported`);
        expect(message).toContain('→ at TRUSTED_ORIGINS');
      },
    );

    it.each(['WEB_ORIGIN', 'BETTER_AUTH_URL', 'TRUSTED_ORIGINS'])(
      'fails in production when %s is missing, and names it',
      (name) => {
        const message = errorMessage({ ...VALID, ...PRODUCTION_ORIGINS, [name]: undefined });
        expect(message).toContain('(1 problem)');
        expect(message).toContain('Missing: required in production');
        expect(message).toContain(`→ at ${name}`);
      },
    );

    it.each(['WEB_ORIGIN', 'BETTER_AUTH_URL', 'TRUSTED_ORIGINS'])(
      'fails in production when %s is http://, and names it',
      (name) => {
        const message = errorMessage({
          ...VALID,
          ...PRODUCTION_ORIGINS,
          [name]: 'http://app.example',
        });
        expect(message).toContain('(1 problem)');
        expect(message).toContain('Not https: "http://app.example"');
        expect(message).toContain(`→ at ${name}`);
      },
    );

    it('ignores wildcard VERCEL_URL in Vercel preview and still requires explicit origins', () => {
      const message = errorMessage({
        ...VALID,
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        VERCEL_URL: '*.vercel.app',
      });
      expect(message).toContain('(3 problems)');
      expect(message).toContain('→ at WEB_ORIGIN');
      expect(message).toContain('→ at BETTER_AUTH_URL');
      expect(message).toContain('→ at TRUSTED_ORIGINS');
    });

    it('rejects out-of-range DATABASE_POOL_MAX', () => {
      const message = errorMessage({ ...VALID, DATABASE_POOL_MAX: '0' });
      expect(message).toContain('(1 problem)');
      expect(message).toContain('→ at DATABASE_POOL_MAX');
    });

    it('names every missing origin variable in production alongside other problems', () => {
      const message = errorMessage({ NODE_ENV: 'production' });
      expect(message).toContain('(5 problems)');
      for (const name of [
        'DATABASE_URL',
        'BETTER_AUTH_SECRET',
        'WEB_ORIGIN',
        'BETTER_AUTH_URL',
        'TRUSTED_ORIGINS',
      ]) {
        expect(message).toContain(`→ at ${name}`);
      }
    });

    it('resolveEnv throws an Error with the formatted report on invalid configuration', () => {
      expect(() => resolveEnv({ DATABASE_URL: '', BETTER_AUTH_SECRET: 'short' })).toThrow(
        /Invalid environment configuration \(2 problems\)/,
      );
    });

    it('treats an empty TRUSTED_ORIGINS as missing in production', () => {
      const message = errorMessage({ ...VALID, ...PRODUCTION_ORIGINS, TRUSTED_ORIGINS: ' , ' });
      expect(message).toContain('Missing: required in production');
      expect(message).toContain('→ at TRUSTED_ORIGINS');
    });

    it('names only the http entry of a mixed TRUSTED_ORIGINS in production', () => {
      const message = errorMessage({
        ...VALID,
        ...PRODUCTION_ORIGINS,
        TRUSTED_ORIGINS: 'https://app.example, http://preview.example',
      });
      expect(message).toContain('(1 problem)');
      expect(message).toContain('Not https: "http://preview.example"');
      expect(message).not.toContain('"https://app.example"');
    });

    it('reports an unparseable or wildcard origin once in production, not also as missing or http', () => {
      const badUrl = errorMessage({ ...VALID, ...PRODUCTION_ORIGINS, WEB_ORIGIN: 'not a url' });
      expect(badUrl).toContain('(1 problem)');
      expect(badUrl).not.toContain('Not https');

      const wildcard = errorMessage({
        ...VALID,
        ...PRODUCTION_ORIGINS,
        TRUSTED_ORIGINS: 'https://*.app.example',
      });
      expect(wildcard).toContain('(1 problem)');
      expect(wildcard).toContain('wildcards are not supported');
      expect(wildcard).not.toContain('Missing');
    });

    it('makes loadEnv print the report and exit with code 1, without a stack trace', () => {
      const result = spawnSync(
        process.execPath,
        [
          '--import',
          'tsx',
          '--eval',
          "import('./src/shared/env.ts').then((m) => m.loadEnv({ DATABASE_URL: '', BETTER_AUTH_SECRET: 'short' }))",
        ],
        { cwd: path.resolve(import.meta.dirname, '../..'), encoding: 'utf8' },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Invalid environment configuration (2 problems)');
      expect(result.stderr).toContain('→ at DATABASE_URL');
      expect(result.stderr).toContain(ENV_HINT);
      expect(result.stderr).not.toMatch(/ZodError|\n\s+at .+:\d+:\d+/);
      expect(result.stdout).toBe('');
    });
  });
});
