import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  campaigns,
  clientFacts,
  knowledgeFacts,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  session,
  user,
} from '../db/schema.js';
import type { PlatformRoleKey } from '../modules/authz/index.js';
import type { AuditLogPort } from '../shared/audit.js';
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

describe('client facts and knowledge facts PostgreSQL HTTP integration', () => {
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
    const email = `facts-${generateId()}@example.com`;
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
        grantedReason: 'facts integration test',
      });
      await enrolInTwoFactor(database, userId);
    }

    return { id: userId, email, name, cookie };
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
    await database.db.delete(knowledgeFacts);
    await database.db.delete(clientFacts);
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

  describe('client facts (staff-only CRUD, atomic JSONB merge, and audits)', () => {
    it('lets platform staff read defaults and update fields preserving siblings while denying client users', async () => {
      const ownerA = await signUpUser('Owner A');
      const ownerB = await signUpUser('Owner B');
      const staff = await signUpUser('Nusrat Jahan', 'platform_admin');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Kanchan Bake House', createdByUserId: ownerA.id },
      );

      // 3-4. Client user of Org A receives 403 FORBIDDEN on GET and PATCH client-facts
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
            method: 'GET',
            headers: authHeaders(ownerA.cookie, false),
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
            method: 'PATCH',
            headers: authHeaders(ownerA.cookie),
            body: JSON.stringify({ companyName: 'Client Blocked' }),
          })
        ).status,
      ).toBe(403);

      // Non-member Client B receives 404 NOT_FOUND on GET and PATCH
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
            method: 'GET',
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
            method: 'PATCH',
            headers: authHeaders(ownerB.cookie),
            body: JSON.stringify({ companyName: 'Cross-tenant' }),
          })
        ).status,
      ).toBe(404);

      // 1. Platform staff reads empty 45-field defaults when no record exists yet
      const emptyRes = await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
        method: 'GET',
        headers: authHeaders(staff.cookie, false),
      });
      expect(emptyRes.status).toBe(200);
      const emptyBody = (await emptyRes.json()) as {
        clientFacts: { organisationId: string; companyName: string | null; brandColors: string[] };
        createdAt: string | null;
        updatedAt: string | null;
      };
      expect(emptyBody.clientFacts.organisationId).toBe(orgA.id);
      expect(emptyBody.clientFacts.companyName).toBeNull();
      expect(emptyBody.clientFacts.brandColors).toEqual([]);
      expect(emptyBody.createdAt).toBeNull();

      // 2. Staff updates initial fields (without needing conversation takeover)
      const patch1 = await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
        method: 'PATCH',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          companyName: 'Kanchan Bake House',
          industry: 'Artisan Bakery',
          totalBudget: 1_500_000,
          brandColors: ['Cream', 'Terracotta'],
        }),
      });
      expect(patch1.status).toBe(200);
      const body1 = (await patch1.json()) as {
        clientFacts: {
          id?: string;
          companyName: string | null;
          industry: string | null;
          totalBudget: number | null;
          brandColors: string[];
        };
        createdAt: string | null;
      };
      expect(body1.createdAt).not.toBeNull();
      expect(body1.clientFacts).toMatchObject({
        companyName: 'Kanchan Bake House',
        industry: 'Artisan Bakery',
        totalBudget: 1_500_000,
        brandColors: ['Cream', 'Terracotta'],
      });

      // 5. Updating another field preserves existing fields (sequential + concurrent atomic merge)
      const [pWebsite, pLaunch] = await Promise.all([
        api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
          method: 'PATCH',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ website: 'https://kanchan.example' }),
        }),
        api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
          method: 'PATCH',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ expectedLaunchDate: '2026-12-25T10:00:00.000Z' }),
        }),
      ]);
      expect(pWebsite.status).toBe(200);
      expect(pLaunch.status).toBe(200);

      const readAfter = await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
        method: 'GET',
        headers: authHeaders(staff.cookie, false),
      });
      expect(readAfter.status).toBe(200);
      const afterBody = (await readAfter.json()) as {
        clientFacts: Record<string, unknown>;
      };
      expect(afterBody.clientFacts).toMatchObject({
        companyName: 'Kanchan Bake House',
        industry: 'Artisan Bakery',
        website: 'https://kanchan.example',
        totalBudget: 1_500_000,
        brandColors: ['Cream', 'Terracotta'],
        expectedLaunchDate: '2026-12-25T10:00:00.000Z',
      });

      // 16. Audit logs persisted
      const logs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, 'facts.client_facts.updated'));
      expect(logs).toHaveLength(3);

      // 15. Invalid payloads return 400
      for (const badBody of [
        {},
        { companyName: '   ' },
        { totalBudget: -10 },
        { totalBudget: 99.5 },
        { expectedLaunchDate: '2026-12-25' },
        { extraField: 'not allowed' },
      ]) {
        expect(
          (
            await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
              method: 'PATCH',
              headers: authHeaders(staff.cookie),
              body: JSON.stringify(badBody),
            })
          ).status,
        ).toBe(400);
      }
    });
  });

  describe('knowledge facts (client/staff CRUD, cross-tenant isolation, reserved sources)', () => {
    it('supports member CRUD, staff cross-org access, cross-tenant 404 isolation, and reserved source rejection', async () => {
      const ownerA = await signUpUser('Owner A');
      const ownerB = await signUpUser('Owner B');
      const staff = await signUpUser('Tanvir Ahmed', 'platform_admin');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: ownerA.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: ownerB.id },
      );
      const campA = await container.campaigns.createCampaign({
        actor: {
          userId: ownerA.id,
          sessionId: generateId(),
          email: ownerA.email,
          name: ownerA.name,
          emailVerified: true,
          mfaEnabled: false,
        },
        organisationId: orgA.id,
        name: 'Eid Launch',
        requestId: null,
      });
      const campB = await container.campaigns.createCampaign({
        actor: {
          userId: ownerB.id,
          sessionId: generateId(),
          email: ownerB.email,
          name: ownerB.name,
          emailVerified: true,
          mfaEnabled: false,
        },
        organisationId: orgB.id,
        name: 'Org B Campaign',
        requestId: null,
      });

      // 7. Client adds chat-sourced knowledge fact to their own organisation
      const createRes = await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
        method: 'POST',
        headers: authHeaders(ownerA.cookie),
        body: JSON.stringify({
          statement: 'Free delivery inside Dhaka on orders above 1500 BDT',
          campaignId: campA.id,
        }),
      });
      expect(createRes.status).toBe(201);
      const { fact } = (await createRes.json()) as {
        fact: {
          id: string;
          organisationId: string;
          campaignId: string | null;
          statement: string;
          source: string;
          createdByUserId: string | null;
        };
      };
      expect(fact).toMatchObject({
        organisationId: orgA.id,
        campaignId: campA.id,
        source: 'chat',
        createdByUserId: ownerA.id,
      });

      // 6. Client lists and retrieves their organisation's knowledge facts
      const listRes = await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
        method: 'GET',
        headers: authHeaders(ownerA.cookie, false),
      });
      expect(listRes.status).toBe(200);
      const listBody = (await listRes.json()) as {
        items: Array<{ id: string }>;
        pagination: { total: number };
      };
      expect(listBody.items.map((i) => i.id)).toEqual([fact.id]);

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`, {
            method: 'GET',
            headers: authHeaders(ownerA.cookie, false),
          })
        ).status,
      ).toBe(200);

      // 14. Platform staff can access Client Facts and Knowledge Facts across both orgs
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
            method: 'GET',
            headers: authHeaders(staff.cookie, false),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgB.id}/client-facts`, {
            method: 'GET',
            headers: authHeaders(staff.cookie, false),
          })
        ).status,
      ).toBe(200);

      // 10-12. Client B cannot read, create, update, or delete Org A's knowledge facts
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
            method: 'GET',
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`, {
            method: 'GET',
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
            method: 'POST',
            headers: authHeaders(ownerB.cookie),
            body: JSON.stringify({ statement: 'Cross-tenant create' }),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`, {
            method: 'PATCH',
            headers: authHeaders(ownerB.cookie),
            body: JSON.stringify({ statement: 'Cross-tenant update' }),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`, {
            method: 'DELETE',
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Cross-tenant campaignId inside Org A is also rejected with 404
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
            method: 'POST',
            headers: authHeaders(ownerA.cookie),
            body: JSON.stringify({
              statement: 'Foreign campaign link attempt',
              campaignId: campB.id,
            }),
          })
        ).status,
      ).toBe(404);

      // 13. Reserved brief/campaign sources rejected with 403; invalid enum/blank text rejected with 400
      for (const source of ['brief', 'campaign']) {
        expect(
          (
            await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
              method: 'POST',
              headers: authHeaders(ownerA.cookie),
              body: JSON.stringify({ statement: 'Reserved source', source }),
            })
          ).status,
        ).toBe(403);
      }
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
            method: 'POST',
            headers: authHeaders(ownerA.cookie),
            body: JSON.stringify({ statement: '   ' }),
          })
        ).status,
      ).toBe(400);

      // 8. Client updates their own knowledge fact
      const updateRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`,
        {
          method: 'PATCH',
          headers: authHeaders(ownerA.cookie),
          body: JSON.stringify({ statement: 'Free delivery across all of Bangladesh' }),
        },
      );
      expect(updateRes.status).toBe(200);
      const updatedBody = (await updateRes.json()) as { fact: { statement: string } };
      expect(updatedBody.fact.statement).toBe('Free delivery across all of Bangladesh');

      // 9. Client deletes their own knowledge fact
      const deleteRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`,
        {
          method: 'DELETE',
          headers: authHeaders(ownerA.cookie, false),
        },
      );
      expect(deleteRes.status).toBe(200);
      expect(await deleteRes.json()).toEqual({ deleted: true, id: fact.id });

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/knowledge-facts/${fact.id}`, {
            method: 'GET',
            headers: authHeaders(ownerA.cookie, false),
          })
        ).status,
      ).toBe(404);

      // 16. Audit logs persisted
      const logs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, fact.id));
      expect(logs.map((l) => l.action)).toEqual(
        expect.arrayContaining([
          'facts.knowledge.created',
          'facts.knowledge.updated',
          'facts.knowledge.deleted',
        ]),
      );
    });
  });

  describe('transaction atomicity and OpenAPI docs', () => {
    it('leaves zero partial updates when an audit failure rolls back client_facts or knowledge_facts writes', async () => {
      const owner = await signUpUser('Rollback Owner');
      const staff = await signUpUser('Rollback Staff', 'platform_admin');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Rollback Org',
        createdByUserId: owner.id,
      });

      let failNextAudit = false;
      const realAudit = container.auditLog;
      const failingAuditLog: AuditLogPort = {
        async append(entry, tx) {
          if (failNextAudit && entry.outcome === 'success') {
            throw new Error('Simulated audit failure');
          }
          return realAudit.append(entry, tx);
        },
      };

      const failingContainer = createContainer(env, {
        mailer: noopMailer,
        auditLog: failingAuditLog,
      });
      const failingApi = createApiApp(failingContainer);

      try {
        // Seed initial client_facts cleanly
        const okPatch = await failingApi.app.request(
          `/api/v1/organisations/${org.id}/client-facts`,
          {
            method: 'PATCH',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({ companyName: 'Initial Name' }),
          },
        );
        expect(okPatch.status).toBe(200);

        failNextAudit = true;

        const failedCf = await failingApi.app.request(
          `/api/v1/organisations/${org.id}/client-facts`,
          {
            method: 'PATCH',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({ companyName: 'Should Rollback' }),
          },
        );
        expect(failedCf.status).toBe(500);

        const failedKf = await failingApi.app.request(
          `/api/v1/organisations/${org.id}/knowledge-facts`,
          {
            method: 'POST',
            headers: authHeaders(owner.cookie),
            body: JSON.stringify({ statement: 'Should Rollback Fact' }),
          },
        );
        expect(failedKf.status).toBe(500);

        // Verify database retained Initial Name and zero Rolled-back knowledge facts
        const readCf = await api.app.request(`/api/v1/organisations/${org.id}/client-facts`, {
          method: 'GET',
          headers: authHeaders(staff.cookie, false),
        });
        const cfBody = (await readCf.json()) as {
          clientFacts: { companyName: string | null };
        };
        expect(cfBody.clientFacts.companyName).toBe('Initial Name');

        const readKf = await api.app.request(`/api/v1/organisations/${org.id}/knowledge-facts`, {
          method: 'GET',
          headers: authHeaders(owner.cookie, false),
        });
        const kfBody = (await readKf.json()) as { items: unknown[] };
        expect(kfBody.items).toEqual([]);
      } finally {
        await failingContainer.close();
      }
    });

    it('exposes Client Facts and Knowledge Facts paths in /api/openapi.json and rejects unauthenticated callers', async () => {
      const dummyId = generateId();
      expect((await api.app.request(`/api/v1/organisations/${dummyId}/client-facts`)).status).toBe(
        401,
      );
      expect(
        (await api.app.request(`/api/v1/organisations/${dummyId}/knowledge-facts`)).status,
      ).toBe(401);

      const docRes = await api.app.request('/api/openapi.json');
      expect(docRes.status).toBe(200);
      const doc = (await docRes.json()) as { paths: Record<string, unknown> };
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/organisations/{id}/client-facts',
          '/api/v1/organisations/{id}/knowledge-facts',
          '/api/v1/organisations/{id}/knowledge-facts/{factId}',
        ]),
      );
    });
  });
});
