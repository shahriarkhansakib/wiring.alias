import { execFileSync } from 'node:child_process';
import path from 'node:path';

export default function globalSetup() {
  const repoRoot = path.resolve(import.meta.dirname, '../../..');
  const apiDir = path.join(repoRoot, 'apps/api');
  const tsxBin = path.join(
    apiDir,
    'node_modules/.bin',
    process.platform === 'win32' ? 'tsx.cmd' : 'tsx',
  );

  execFileSync(tsxBin, ['src/db/seed-e2e.ts'], {
    cwd: apiDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      ALIAS_DB_ENV: process.env.ALIAS_DB_ENV ?? 'dev',
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://alias:alias@127.0.0.1:5433/alias',
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ?? 'e2e-test-only-better-auth-secret-at-least-32-chars',
      WEB_ORIGIN: process.env.WEB_ORIGIN ?? 'http://localhost:3100',
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3100',
      TRUSTED_ORIGINS: process.env.TRUSTED_ORIGINS ?? 'http://localhost:3100',
      AUTH_RATE_LIMIT_ENABLED: 'false',
      AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
      LOG_LEVEL: 'silent',
    },
  });
}
