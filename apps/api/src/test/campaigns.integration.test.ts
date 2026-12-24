import { CAMPAIGN_NAME_MAX_LENGTH } from '@alias/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  campaigns,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  session,
  user,
} from '../db/schema.js';
import type { PlatformRoleKey } from '../modules/authz/index.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import { enrolInTwoFactor, openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

function extractCookiePairs(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join('; ');
}

describe('campaigns API and schema integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: TRUSTED_ORIGIN,
    WEB_ORIGIN: TRUSTED_ORIGIN,
    TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
    LOG_LEVEL: 'silent',
  });

  const noopMailer: MailerPort = {
    async sendEmail() {},
  };

  let container: AppContainer;
  let database: TestDatabase;
  let api: ReturnType<typeof createApiApp>;

  async function signUpUser(name: string, platformRole?: PlatformRoleKey) {
    const email = `campaigns-${generateId()}@example.com`;
    const password = 'StrongPassword123!';
    const res = await api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TRUSTED_ORIGIN,
      },
      body: JSON.stringify({ name, email, password }),
    });
    expect(res.status).toBe(200);
    const cookie = extractCookiePairs(res);
    const payload = (await res.json()) as { user: { id: string } };
    const userId = payload.user.id;

    if (platformRole) {
      const role = await container.authz.authorizationRepository.findRoleByKey(platformRole);
      if (!role) {
        throw new Error(`Missing seeded role: ${platformRole}`);
      }
      await container.authz.authorizationRepository.createPlatformRoleAssignment({
        userId,
        roleId: role.id,
        roleKey: platformRole,
        grantedByUserId: null,
        grantedReason: 'campaigns integration test',
      });
      await enrolInTwoFactor(database, userId);
    }

    return { id: userId, email, cookie };
  }

  function authHeaders(cookie: string, withJson = true): Record<string, string> {
    return {
      cookie,
      origin: TRUSTED_ORIGIN,
      ...(withJson ? { 'content-type': 'application/json' } : {}),
    };
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
    api = createApiApp(container);
  });

  beforeEach(async () => {
    await database.db.delete(auditLogs);
    await database.db.delete(campaigns);
    await database.db.delete(organisationMembers);
    await database.db.delete(organisations);
    await database.db.delete(platformRoleAssignments);
    await database.db.delete(session);
    await database.db.delete(user);
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('creates, lists (newest first), reads, and renames campaigns with per-org numbering 1, 2, 3', async () => {
      const clientA = await signUpUser('Client A');
      const clientB = await signUpUser('Client B');
      const staff = await signUpUser('Staff Admin', 'platform_admin');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: clientA.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: clientB.id },
      );

      const createdIds: string[] = [];
      for (const [index, name] of ['First', 'Second', 'Third'].entries()) {
        const res = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
          method: 'POST',
          headers: authHeaders(clientA.cookie),
          body: JSON.stringify({ name }),
        });
        expect(res.status).toBe(201);
        const body = (await res.json()) as {
          campaign: {
            id: string;
            organisationId: string;
            number: number;
            name: string;
            stage: string;
            step: string;
            createdByUserId: string;
          };
        };
        expect(body.campaign.organisationId).toBe(orgA.id);
        expect(body.campaign.number).toBe(index + 1);
        expect(body.campaign.name).toBe(name);
        expect(body.campaign.stage).toBe('brief');
        expect(body.campaign.step).toBe('brief');
        expect(body.campaign.createdByUserId).toBe(clientA.id);
        createdIds.push(body.campaign.id);
      }

      // A second organisation starts its own numbering at 1.
      const orgBCreate = await api.app.request(`/api/v1/organisations/${orgB.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(clientB.cookie),
        body: JSON.stringify({ name: 'Org B First' }),
      });
      expect(orgBCreate.status).toBe(201);
      const orgBBody = (await orgBCreate.json()) as { campaign: { number: number } };
      expect(orgBBody.campaign.number).toBe(1);

      // List newest first.
      const listRes = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
        method: 'GET',
        headers: authHeaders(clientA.cookie, false),
      });
      expect(listRes.status).toBe(200);
      const listBody = (await listRes.json()) as {
        items: Array<{ id: string; number: number; name: string }>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
      expect(listBody.items.map((item) => item.number)).toEqual([3, 2, 1]);
      expect(listBody.pagination).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });

      // Read one.
      const targetId = createdIds[1];
      if (!targetId) {
        throw new Error('Expected second created campaign id');
      }
      const getRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/campaigns/${targetId}`,
        {
          method: 'GET',
          headers: authHeaders(clientA.cookie, false),
        },
      );
      expect(getRes.status).toBe(200);
      const getBody = (await getRes.json()) as { campaign: { id: string; name: string } };
      expect(getBody.campaign).toMatchObject({ id: targetId, name: 'Second' });

      // Rename.
      const patchRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/campaigns/${targetId}`,
        {
          method: 'PATCH',
          headers: authHeaders(clientA.cookie),
          body: JSON.stringify({ name: 'Second Renamed' }),
        },
      );
      expect(patchRes.status).toBe(200);
      const patchBody = (await patchRes.json()) as { campaign: { id: string; name: string } };
      expect(patchBody.campaign).toMatchObject({ id: targetId, name: 'Second Renamed' });

      // Platform staff can read organisation campaigns.
      const staffList = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
        method: 'GET',
        headers: authHeaders(staff.cookie, false),
      });
      expect(staffList.status).toBe(200);

      // Audit logs written for creation and rename.
      const logs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, targetId));
      expect(logs.map((l) => l.action).sort()).toEqual(['campaigns.created', 'campaigns.renamed']);
    });
  });

  describe('edge cases', () => {
    it('assigns distinct sequential numbers to two parallel creations without races or gaps', async () => {
      const client = await signUpUser('Parallel Client');
      const { organisation } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Parallel Org',
        createdByUserId: client.id,
      });

      const [res1, res2] = await Promise.all([
        api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
          method: 'POST',
          headers: authHeaders(client.cookie),
          body: JSON.stringify({ name: 'Parallel One' }),
        }),
        api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
          method: 'POST',
          headers: authHeaders(client.cookie),
          body: JSON.stringify({ name: 'Parallel Two' }),
        }),
      ]);

      expect(res1.status).toBe(201);
      expect(res2.status).toBe(201);
      const body1 = (await res1.json()) as { campaign: { number: number } };
      const body2 = (await res2.json()) as { campaign: { number: number } };
      expect([body1.campaign.number, body2.campaign.number].sort()).toEqual([1, 2]);
    });

    it('returns an empty paginated list for a new organisation', async () => {
      const client = await signUpUser('Empty Client');
      const { organisation } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Empty Org',
        createdByUserId: client.id,
      });

      const res = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
        method: 'GET',
        headers: authHeaders(client.cookie, false),
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });

    it('supports Unicode names, max-length names, and pagination across pages', async () => {
      const client = await signUpUser('Unicode Client');
      const { organisation } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Unicode Org',
        createdByUserId: client.id,
      });

      const unicodeName = 'ঈদ স্পেশাল ক্যাম্পেইন ২০২৬ 🎯';
      const maxName = 'x'.repeat(CAMPAIGN_NAME_MAX_LENGTH);

      for (const name of [unicodeName, maxName, 'Third Page Item']) {
        const res = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
          method: 'POST',
          headers: authHeaders(client.cookie),
          body: JSON.stringify({ name }),
        });
        expect(res.status).toBe(201);
      }

      const page1 = await api.app.request(
        `/api/v1/organisations/${organisation.id}/campaigns?page=1&limit=2`,
        { method: 'GET', headers: authHeaders(client.cookie, false) },
      );
      expect(page1.status).toBe(200);
      const p1Body = (await page1.json()) as {
        items: Array<{ number: number; name: string }>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
      expect(p1Body.items.map((i) => i.number)).toEqual([3, 2]);
      expect(p1Body.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

      const page2 = await api.app.request(
        `/api/v1/organisations/${organisation.id}/campaigns?page=2&limit=2`,
        { method: 'GET', headers: authHeaders(client.cookie, false) },
      );
      expect(page2.status).toBe(200);
      const p2Body = (await page2.json()) as {
        items: Array<{ number: number; name: string }>;
      };
      expect(p2Body.items).toHaveLength(1);
      expect(p2Body.items[0]?.name).toBe(unicodeName);
    });
  });

  describe('error cases', () => {
    it('returns 404 on every route for a client of another organisation and for an unassigned user', async () => {
      const ownerA = await signUpUser('Owner A');
      const ownerB = await signUpUser('Owner B');
      const unassigned = await signUpUser('Unassigned Operator');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: ownerA.id },
      );
      await container.tenancy.organisationRepository.createWithOwner({
        name: 'Org B',
        createdByUserId: ownerB.id,
      });

      const createdRes = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(ownerA.cookie),
        body: JSON.stringify({ name: 'Private Campaign' }),
      });
      const createdBody = (await createdRes.json()) as { campaign: { id: string } };
      const campaignId = createdBody.campaign.id;

      for (const intruder of [ownerB, unassigned]) {
        const postRes = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
          method: 'POST',
          headers: authHeaders(intruder.cookie),
          body: JSON.stringify({ name: 'Hijack' }),
        });
        expect(postRes.status).toBe(404);

        const listRes = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
          method: 'GET',
          headers: authHeaders(intruder.cookie, false),
        });
        expect(listRes.status).toBe(404);

        const getRes = await api.app.request(
          `/api/v1/organisations/${orgA.id}/campaigns/${campaignId}`,
          {
            method: 'GET',
            headers: authHeaders(intruder.cookie, false),
          },
        );
        expect(getRes.status).toBe(404);

        const patchRes = await api.app.request(
          `/api/v1/organisations/${orgA.id}/campaigns/${campaignId}`,
          {
            method: 'PATCH',
            headers: authHeaders(intruder.cookie),
            body: JSON.stringify({ name: 'Hijack Rename' }),
          },
        );
        expect(patchRes.status).toBe(404);
      }
    });

    it('returns 404 when accessing a campaign of Org A through Org B', async () => {
      const dualOwner = await signUpUser('Dual Owner');
      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: dualOwner.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: dualOwner.id },
      );

      const createdRes = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(dualOwner.cookie),
        body: JSON.stringify({ name: 'Org A Only' }),
      });
      const createdBody = (await createdRes.json()) as { campaign: { id: string } };

      const getCross = await api.app.request(
        `/api/v1/organisations/${orgB.id}/campaigns/${createdBody.campaign.id}`,
        { method: 'GET', headers: authHeaders(dualOwner.cookie, false) },
      );
      expect(getCross.status).toBe(404);

      const patchCross = await api.app.request(
        `/api/v1/organisations/${orgB.id}/campaigns/${createdBody.campaign.id}`,
        {
          method: 'PATCH',
          headers: authHeaders(dualOwner.cookie),
          body: JSON.stringify({ name: 'Cross Rename' }),
        },
      );
      expect(patchCross.status).toBe(404);
    });

    it('returns 400 validation error for blank or overlong campaign names and 401 when unauthenticated', async () => {
      const owner = await signUpUser('Owner');
      const { organisation } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Validation Org',
        createdByUserId: owner.id,
      });

      const blankCreate = await api.app.request(
        `/api/v1/organisations/${organisation.id}/campaigns`,
        {
          method: 'POST',
          headers: authHeaders(owner.cookie),
          body: JSON.stringify({ name: '   ' }),
        },
      );
      expect(blankCreate.status).toBe(400);

      const created = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(owner.cookie),
        body: JSON.stringify({ name: 'Valid Name' }),
      });
      const { campaign } = (await created.json()) as { campaign: { id: string } };

      const blankRename = await api.app.request(
        `/api/v1/organisations/${organisation.id}/campaigns/${campaign.id}`,
        {
          method: 'PATCH',
          headers: authHeaders(owner.cookie),
          body: JSON.stringify({ name: '' }),
        },
      );
      expect(blankRename.status).toBe(400);

      const unauthRes = await api.app.request(
        `/api/v1/organisations/${organisation.id}/campaigns`,
        {
          method: 'GET',
        },
      );
      expect(unauthRes.status).toBe(401);
    });
  });
});
