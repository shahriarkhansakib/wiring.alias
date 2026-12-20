import { MAX_ORGANISATIONS_PER_USER, mapRunStageToStep } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import {
  DEMO_ORGANISATIONS,
  DEMO_USERS,
  requireDemoSeedPassword,
  runDemoSeed,
} from './seed-demo.js';

describe('seed-demo unit', () => {
  describe('happy paths', () => {
    it('defines the nine demo organisations with @demo.alias.local users across all four steps', () => {
      expect(DEMO_ORGANISATIONS).toHaveLength(9);
      expect(DEMO_ORGANISATIONS.map((org) => org.name)).toEqual([
        'Kanchan Bake House',
        'Kanchan Catering',
        'Shapla Weaves',
        'Padma Pottery House',
        'Sreemangal Leaf Co.',
        'Karnafuli Leatherworks',
        'Banani Botanicals',
        'Uttara Fitwear',
        'Gazipur Green Nursery',
      ]);

      const userEmails = new Set(DEMO_USERS.map((u) => u.email));
      for (const email of userEmails) {
        expect(email).toMatch(/@demo\.alias\.local$/);
      }

      const orgCountByOwner = new Map<string, number>();
      const steps = new Set<string>();
      for (const org of DEMO_ORGANISATIONS) {
        expect(userEmails.has(org.ownerEmail)).toBe(true);
        orgCountByOwner.set(org.ownerEmail, (orgCountByOwner.get(org.ownerEmail) ?? 0) + 1);
        for (const member of org.memberEmails) {
          expect(userEmails.has(member)).toBe(true);
        }
        expect(org.campaigns.length).toBeGreaterThan(0);
        for (const campaign of org.campaigns) {
          steps.add(mapRunStageToStep(campaign.stage));
        }
      }

      for (const count of orgCountByOwner.values()) {
        expect(count).toBeLessThanOrEqual(MAX_ORGANISATIONS_PER_USER);
      }
      expect(steps).toEqual(new Set(['brief', 'budget', 'creatives', 'live']));
    });

    it('accepts a valid DEMO_SEED_PASSWORD', () => {
      expect(requireDemoSeedPassword('LocalDemoPass123!')).toBe('LocalDemoPass123!');
    });
  });

  describe('edge cases', () => {
    it('trims surrounding whitespace and accepts an 8-character password', () => {
      expect(requireDemoSeedPassword('  Pass1234  ')).toBe('Pass1234');
    });

    it('rejects a 7-character password', () => {
      expect(() => requireDemoSeedPassword('Pass123')).toThrow(/DEMO_SEED_PASSWORD/);
    });
  });

  describe('error cases', () => {
    it('refuses to run when DEMO_SEED_PASSWORD is unset or blank', async () => {
      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'dev',
          demoPassword: undefined,
        }),
      ).rejects.toThrow(/DEMO_SEED_PASSWORD is unset/);

      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://alias:alias@localhost:5433/alias',
          nodeEnv: 'development',
          dbEnv: 'dev',
          demoPassword: '   ',
        }),
      ).rejects.toThrow(/DEMO_SEED_PASSWORD is unset/);
    });

    it('refuses production-looking URLs and non-allowed remote hosts before connecting', async () => {
      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://user:pass@ep-prod-123.neon.tech/alias_prod',
          nodeEnv: 'development',
          dbEnv: 'staging',
          demoPassword: 'ValidPassword123!',
        }),
      ).rejects.toThrow(/looks like a production database/);

      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://user:pass@ep-staging-123.neon.tech/alias_staging',
          nodeEnv: 'development',
          dbEnv: 'staging',
          demoPassword: 'ValidPassword123!',
        }),
      ).rejects.toThrow(/non-local database host/);
    });
  });
});
