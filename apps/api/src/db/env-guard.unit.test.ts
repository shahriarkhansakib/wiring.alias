import { describe, expect, it } from 'vitest';
import { assertSafeNonProductionDatabase, isProductionLikeDatabaseUrl } from './env-guard.js';
import { decideDeployMigration } from './migrate-on-deploy.js';
import { assertSafeDemoSeedDatabase, runDemoSeed } from './seed-demo.js';
import { assertSafeE2eSeedDatabase } from './seed-e2e.js';

describe('database environment guard and deploy migration', () => {
  describe('happy paths', () => {
    it('allows dev and staging on a local database', () => {
      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'dev',
          command: 'db:reset',
          requireLocalHost: true,
        }),
      ).not.toThrow();

      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'staging',
          command: 'db:reset:schema',
          requireLocalHost: true,
        }),
      ).not.toThrow();
    });

    it('allows staging on a remote Neon staging URL when requireLocalHost is false', () => {
      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl:
            'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/alias_staging',
          nodeEnv: 'development',
          dbEnv: 'staging',
          command: 'db:seed:demo',
          requireLocalHost: false,
        }),
      ).not.toThrow();
    });

    it('allows assertSafeDemoSeedDatabase on dev and staging local databases', () => {
      expect(() =>
        assertSafeDemoSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'dev',
        }),
      ).not.toThrow();

      expect(() =>
        assertSafeDemoSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@127.0.0.1:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'staging',
        }),
      ).not.toThrow();
    });

    it('allows assertSafeDemoSeedDatabase on a remote staging host only when allowedRemoteHost matches exactly', () => {
      expect(() =>
        assertSafeDemoSeedDatabase({
          databaseUrl:
            'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/alias_staging',
          nodeEnv: 'development',
          dbEnv: 'staging',
          allowedRemoteHost: 'ep-staging-123.ap-southeast-1.aws.neon.tech',
        }),
      ).not.toThrow();
    });

    it('allows assertSafeE2eSeedDatabase on localhost and 127.0.0.1', () => {
      expect(() =>
        assertSafeE2eSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'test',
          dbEnv: 'dev',
        }),
      ).not.toThrow();

      expect(() =>
        assertSafeE2eSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@127.0.0.1:5433/alias',
          nodeEnv: 'test',
          dbEnv: 'dev',
        }),
      ).not.toThrow();
    });

    it('runs deploy migrations with DATABASE_URL_DIRECT only when VERCEL_ENV=production', () => {
      expect(
        decideDeployMigration({
          vercelEnv: 'production',
          databaseUrl: 'postgresql://u:p@ep-prod-pooler.neon.tech/alias',
          databaseUrlDirect: 'postgresql://u:p@ep-prod-direct.neon.tech/alias',
        }),
      ).toEqual({
        action: 'migrate',
        databaseUrl: 'postgresql://u:p@ep-prod-direct.neon.tech/alias',
      });

      expect(
        decideDeployMigration({
          vercelEnv: 'preview',
          databaseUrl: 'postgresql://u:p@ep-preview-pooler.neon.tech/alias_preview',
          databaseUrlDirect: 'postgresql://u:p@ep-preview-direct.neon.tech/alias_preview',
          dbEnv: 'staging',
        }),
      ).toMatchObject({ action: 'skip' });

      expect(decideDeployMigration({})).toMatchObject({ action: 'skip' });
    });
  });

  describe('edge cases', () => {
    it('accepts case-insensitive and whitespace-padded ALIAS_DB_ENV values', () => {
      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@127.0.0.1:5433/alias',
          nodeEnv: 'test',
          dbEnv: ' DEV ',
          command: 'db:reset',
          requireLocalHost: true,
        }),
      ).not.toThrow();

      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@[::1]:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'Staging',
          command: 'db:reset',
          requireLocalHost: true,
        }),
      ).not.toThrow();
    });

    it('treats IPv6 loopback ::1 as local for seed-e2e and runDemoSeed', async () => {
      expect(() =>
        assertSafeE2eSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@[::1]:5433/alias',
          nodeEnv: 'test',
          dbEnv: 'dev',
        }),
      ).not.toThrow();

      expect(() =>
        assertSafeDemoSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@[::1]:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'dev',
        }),
      ).not.toThrow();
    });

    it('refuses runDemoSeed when allowedRemoteHost is a different host, substring, trailing dot, or empty', async () => {
      const remoteUrl =
        'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/alias_staging';
      const invalidAllowHosts = [
        'other-host.neon.tech',
        'neon.tech',
        'ep-staging-123',
        'ep-staging-123.ap-southeast-1.aws.neon.tech.',
        '   ',
        '',
      ];

      for (const allowedRemoteHost of invalidAllowHosts) {
        await expect(
          runDemoSeed({
            databaseUrl: remoteUrl,
            nodeEnv: 'development',
            dbEnv: 'staging',
            allowedRemoteHost,
          }),
        ).rejects.toThrow(
          /Refusing db:seed:demo against non-local database host "ep-staging-123\.ap-southeast-1\.aws\.neon\.tech"/,
        );
      }
    });

    it('does not flag non-production names that merely contain letters like product', () => {
      expect(isProductionLikeDatabaseUrl('postgresql://u:p@localhost:5433/product_dev')).toBe(
        false,
      );
    });
  });

  describe('error cases', () => {
    it('refuses NODE_ENV=production', () => {
      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'production',
          dbEnv: 'dev',
          command: 'db:reset',
        }),
      ).toThrow('Refusing db:reset when NODE_ENV=production');
    });

    it('refuses unset or non-dev/staging ALIAS_DB_ENV', () => {
      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: undefined,
          command: 'db:seed:demo',
        }),
      ).toThrow('Refusing db:seed:demo: ALIAS_DB_ENV must be "dev" or "staging" (got unset).');

      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'production',
          command: 'db:reset',
        }),
      ).toThrow('Refusing db:reset: ALIAS_DB_ENV must be "dev" or "staging" (got "production").');
    });

    it('refuses production-looking database URLs even when ALIAS_DB_ENV=dev', async () => {
      const prodUrls = [
        'postgresql://user:pass@ep-prod-123.ap-southeast-1.aws.neon.tech/alias',
        'postgresql://user:pass@prod.db.example.com:5432/alias',
        'postgresql://user:pass@localhost:5433/alias_prod',
        'postgresql://user:pass@localhost:5433/production',
        'postgresql://user:pass@localhost:5433/alias-live',
      ];

      for (const url of prodUrls) {
        expect(() =>
          assertSafeNonProductionDatabase({
            databaseUrl: url,
            nodeEnv: 'development',
            dbEnv: 'dev',
            command: 'db:reset',
          }),
        ).toThrow(/looks like a production database/);

        await expect(
          runDemoSeed({ databaseUrl: url, nodeEnv: 'development', dbEnv: 'dev' }),
        ).rejects.toThrow(/looks like a production database/);
      }
    });

    it('refuses non-local hosts for assertSafeE2eSeedDatabase and names the host', () => {
      expect(() =>
        assertSafeE2eSeedDatabase({
          databaseUrl: 'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/neondb',
          nodeEnv: 'test',
          dbEnv: 'staging',
        }),
      ).toThrow(
        'Refusing seed-e2e against non-local database host "ep-staging-123.ap-southeast-1.aws.neon.tech"',
      );
    });

    it('refuses non-local hosts for runDemoSeed when allowedRemoteHost is unset', async () => {
      await expect(
        runDemoSeed({
          databaseUrl:
            'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/alias_staging',
          nodeEnv: 'development',
          dbEnv: 'staging',
        }),
      ).rejects.toThrow(
        'Refusing db:seed:demo against non-local database host "ep-staging-123.ap-southeast-1.aws.neon.tech"',
      );
    });

    it('refuses NODE_ENV=production for seed-e2e and runDemoSeed even with an exact matching allow host', async () => {
      expect(() =>
        assertSafeE2eSeedDatabase({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'production',
          dbEnv: 'dev',
        }),
      ).toThrow('Refusing seed-e2e when NODE_ENV=production');

      await expect(
        runDemoSeed({
          databaseUrl:
            'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/alias_staging',
          nodeEnv: 'production',
          dbEnv: 'staging',
          allowedRemoteHost: 'ep-staging-123.ap-southeast-1.aws.neon.tech',
        }),
      ).rejects.toThrow('Refusing db:seed:demo when NODE_ENV=production');
    });

    it('refuses production-looking URLs for runDemoSeed even when allowedRemoteHost matches', async () => {
      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://user:pass@ep-prod-123.ap-southeast-1.aws.neon.tech/neondb',
          nodeEnv: 'development',
          dbEnv: 'staging',
          allowedRemoteHost: 'ep-prod-123.ap-southeast-1.aws.neon.tech',
        }),
      ).rejects.toThrow(/looks like a production database/);

      await expect(
        runDemoSeed({
          databaseUrl:
            'postgresql://user:pass@ep-staging-123.ap-southeast-1.aws.neon.tech/alias_prod',
          nodeEnv: 'development',
          dbEnv: 'staging',
          allowedRemoteHost: 'ep-staging-123.ap-southeast-1.aws.neon.tech',
        }),
      ).rejects.toThrow(/looks like a production database/);
    });

    it('refuses non-local hosts when requireLocalHost is true', () => {
      expect(() =>
        assertSafeNonProductionDatabase({
          databaseUrl: 'postgresql://user:pass@db.example.com:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'dev',
          command: 'db:reset',
          requireLocalHost: true,
        }),
      ).toThrow('Refusing db:reset against non-local database host "db.example.com"');
    });

    it('fails with DATABASE_URL_DIRECT when missing on a production deploy', () => {
      expect(() =>
        decideDeployMigration({
          vercelEnv: 'production',
          databaseUrl: 'postgresql://u:p@ep-prod-pooler.neon.tech/alias',
        }),
      ).toThrow(/DATABASE_URL_DIRECT/);
    });

    it('refuses preview deploys configured with a production database', () => {
      expect(() =>
        decideDeployMigration({
          vercelEnv: 'preview',
          databaseUrl: 'postgresql://u:p@ep-prod-123.neon.tech/alias',
        }),
      ).toThrow(/Refusing to run preview deploy against a production database/);

      expect(() =>
        decideDeployMigration({
          vercelEnv: 'preview',
          databaseUrl: 'postgresql://u:p@ep-preview-123.neon.tech/alias',
          dbEnv: 'production',
        }),
      ).toThrow(/Refusing to run preview deploy against a production database/);
    });
  });
});
