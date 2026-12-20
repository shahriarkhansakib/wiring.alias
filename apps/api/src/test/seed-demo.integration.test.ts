import { count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  campaigns,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  user,
} from '../db/schema.js';
import { DEMO_ORGANISATIONS, DEMO_USERS, runDemoSeed } from '../db/seed-demo.js';
import { loadEnv } from '../shared/env.js';
import { openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';
const DEMO_PASSWORD = 'DemoSeedTestPassword123!';

function extractCookiePairs(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join('; ');
}

describe('Demo seed PostgreSQL integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: TRUSTED_ORIGIN,
    WEB_ORIGIN: TRUSTED_ORIGIN,
    TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
    LOG_LEVEL: 'silent',
  });

  let database: TestDatabase;
  let container: AppContainer;
  let api: ReturnType<typeof createApiApp>;

  beforeAll(() => {
    database = openTestDatabase(env);
    container = createContainer(env, {
      rateLimitEnabled: false,
      organisationCreateRateLimit: { enabled: false },
      requireEmailVerification: false,
      defaultRequirePlatformMfa: false,
      mailer: { async sendEmail() {} },
    });
    api = createApiApp(container);
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  beforeEach(async () => {
    await resetLocalDatabase(env.databaseUrl);
  });

  async function countRows() {
    const [[userRow], [orgRow], [memberRow], [campaignRow], [staffRow]] = await Promise.all([
      database.db.select({ total: count() }).from(user),
      database.db.select({ total: count() }).from(organisations),
      database.db.select({ total: count() }).from(organisationMembers),
      database.db.select({ total: count() }).from(campaigns),
      database.db.select({ total: count() }).from(platformRoleAssignments),
    ]);
    return {
      users: Number(userRow?.total ?? 0),
      organisations: Number(orgRow?.total ?? 0),
      memberships: Number(memberRow?.total ?? 0),
      campaigns: Number(campaignRow?.total ?? 0),
      staffAssignments: Number(staffRow?.total ?? 0),
    };
  }

  describe('happy paths', () => {
    it('seeding an empty local database creates the nine organisations, users, memberships, and campaigns, and a second run reports nothingToDo', async () => {
      const first = await runDemoSeed({
        databaseUrl: env.databaseUrl,
        nodeEnv: 'test',
        dbEnv: 'dev',
        demoPassword: DEMO_PASSWORD,
        env,
      });

      expect(first).toEqual({
        usersCreated: DEMO_USERS.length,
        organisationsCreated: 9,
        membershipsCreated: 2,
        campaignsCreated: 10,
        nothingToDo: false,
      });

      const countsAfterFirst = await countRows();
      expect(countsAfterFirst).toEqual({
        users: 10,
        organisations: 9,
        memberships: 11, // 9 owner memberships + 2 non-owner memberships
        campaigns: 10,
        staffAssignments: 0,
      });

      const second = await runDemoSeed({
        databaseUrl: env.databaseUrl,
        nodeEnv: 'test',
        dbEnv: 'dev',
        demoPassword: DEMO_PASSWORD,
        env,
      });

      expect(second).toEqual({
        usersCreated: 0,
        organisationsCreated: 0,
        membershipsCreated: 0,
        campaignsCreated: 0,
        nothingToDo: true,
      });

      expect(await countRows()).toEqual(countsAfterFirst);
    });
  });

  describe('edge cases', () => {
    it('completes a partial earlier run without duplicating existing users, organisations, or campaigns', async () => {
      // Pre-create Farzana, Kanchan Bake House, and one of its two campaigns via the real services.
      const signUpRes = await api.app.request('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
        body: JSON.stringify({
          name: 'Farzana Akter',
          email: 'farzana@demo.alias.local',
          password: DEMO_PASSWORD,
        }),
      });
      expect(signUpRes.status).toBe(200);
      const cookie = extractCookiePairs(signUpRes);

      const orgRes = await api.app.request('/api/v1/organisations', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN, cookie },
        body: JSON.stringify({ name: 'Kanchan Bake House' }),
      });
      expect(orgRes.status).toBe(201);
      const { organisation } = (await orgRes.json()) as { organisation: { id: string } };

      const campRes = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN, cookie },
        body: JSON.stringify({ name: 'Kanchan Bake House: Eid cookie boxes' }),
      });
      expect(campRes.status).toBe(201);

      const result = await runDemoSeed({
        databaseUrl: env.databaseUrl,
        nodeEnv: 'test',
        dbEnv: 'dev',
        demoPassword: DEMO_PASSWORD,
        env,
      });

      expect(result).toEqual({
        usersCreated: 9,
        organisationsCreated: 8,
        membershipsCreated: 2,
        campaignsCreated: 9,
        nothingToDo: false,
      });

      expect(await countRows()).toEqual({
        users: 10,
        organisations: 9,
        memberships: 11,
        campaigns: 10,
        staffAssignments: 0,
      });

      const orgRows = await database.db
        .select()
        .from(organisations)
        .where(eq(organisations.name, 'Kanchan Bake House'));
      expect(orgRows).toHaveLength(1);
    });

    it('allows seeded owners and members to sign in locally and access their organisations', async () => {
      await runDemoSeed({
        databaseUrl: env.databaseUrl,
        nodeEnv: 'test',
        dbEnv: 'dev',
        demoPassword: DEMO_PASSWORD,
        env,
      });

      // Owner Farzana sees Kanchan Bake House and Kanchan Catering
      const farzanaLogin = await api.app.request('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
        body: JSON.stringify({ email: 'farzana@demo.alias.local', password: DEMO_PASSWORD }),
      });
      expect(farzanaLogin.status).toBe(200);
      const farzanaOrgsRes = await api.app.request('/api/v1/organisations', {
        headers: { cookie: extractCookiePairs(farzanaLogin) },
      });
      expect(farzanaOrgsRes.status).toBe(200);
      const farzanaOrgs = (await farzanaOrgsRes.json()) as { items: Array<{ name: string }> };
      expect(farzanaOrgs.items.map((o) => o.name).sort()).toEqual([
        'Kanchan Bake House',
        'Kanchan Catering',
      ]);

      // Member Arif sees Kanchan Bake House
      const arifLogin = await api.app.request('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
        body: JSON.stringify({ email: 'arif@demo.alias.local', password: DEMO_PASSWORD }),
      });
      expect(arifLogin.status).toBe(200);
      const arifOrgsRes = await api.app.request('/api/v1/organisations', {
        headers: { cookie: extractCookiePairs(arifLogin) },
      });
      expect(arifOrgsRes.status).toBe(200);
      const arifOrgs = (await arifOrgsRes.json()) as { items: Array<{ name: string }> };
      expect(arifOrgs.items.map((o) => o.name)).toEqual(['Kanchan Bake House']);
    });
  });

  describe('error cases', () => {
    it('refuses production-looking or non-allowed remote hosts and leaves the database empty', async () => {
      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://user:pass@ep-prod-123.neon.tech/alias_prod',
          nodeEnv: 'development',
          dbEnv: 'staging',
          demoPassword: DEMO_PASSWORD,
          env,
        }),
      ).rejects.toThrow(/looks like a production database/);

      await expect(
        runDemoSeed({
          databaseUrl: 'postgresql://user:pass@ep-staging-123.neon.tech/alias_staging',
          nodeEnv: 'development',
          dbEnv: 'staging',
          demoPassword: DEMO_PASSWORD,
          env,
        }),
      ).rejects.toThrow(/non-local database host/);

      expect(await countRows()).toEqual({
        users: 0,
        organisations: 0,
        memberships: 0,
        campaigns: 0,
        staffAssignments: 0,
      });
    });

    it('refuses unset DEMO_SEED_PASSWORD and leaves the database empty', async () => {
      await expect(
        runDemoSeed({
          databaseUrl: env.databaseUrl,
          nodeEnv: 'test',
          dbEnv: 'dev',
          demoPassword: undefined,
          env,
        }),
      ).rejects.toThrow(/DEMO_SEED_PASSWORD/);

      expect(await countRows()).toEqual({
        users: 0,
        organisations: 0,
        memberships: 0,
        campaigns: 0,
        staffAssignments: 0,
      });
    });

    it('never creates any super_admin or platform_admin assignment', async () => {
      await runDemoSeed({
        databaseUrl: env.databaseUrl,
        nodeEnv: 'test',
        dbEnv: 'dev',
        demoPassword: DEMO_PASSWORD,
        env,
      });

      const assignments = await database.db.select().from(platformRoleAssignments);
      expect(assignments).toEqual([]);
      expect(DEMO_ORGANISATIONS).toHaveLength(9);
    });
  });
});
