import {
  ApiErrorEnvelopeSchema,
  CreateOrganisationResponseSchema,
  GetOrganisationResponseSchema,
  ListOrganisationsResponseSchema,
  RenameOrganisationResponseSchema,
} from '@alias/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { auditLogs, organisationMembers, organisations, user } from '../db/schema.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import { openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

function extractCookiePairs(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join('; ');
}

describe('Organisations API PostgreSQL integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: TRUSTED_ORIGIN,
    WEB_ORIGIN: TRUSTED_ORIGIN,
    TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
    LOG_LEVEL: 'silent',
  });

  let container: AppContainer;
  let database: TestDatabase;
  let api: ReturnType<typeof createApiApp>;
  const extraContainers: AppContainer[] = [];

  async function signUpUser(
    name: string,
    email: string,
  ): Promise<{ userId: string; cookie: string }> {
    const res = await api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TRUSTED_ORIGIN,
      },
      body: JSON.stringify({ name, email, password: 'TestPassword123!' }),
    });
    expect(res.status).toBe(200);
    const cookie = extractCookiePairs(res);
    expect(cookie).toContain('better-auth.session_token=');

    const [created] = await database.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    if (!created) {
      throw new Error(`Expected user row for ${email}`);
    }
    return { userId: created.id, cookie };
  }

  async function createOrgViaApi(cookie: string, name: string, targetApp = api.app) {
    return targetApp.request('/api/v1/organisations', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TRUSTED_ORIGIN,
        cookie,
      },
      body: JSON.stringify({ name }),
    });
  }

  beforeAll(async () => {
    database = openTestDatabase(env);
    container = createContainer(env, {
      defaultRequirePlatformMfa: false,
    });
    api = createApiApp(container);
  });

  beforeEach(async () => {
    await resetLocalDatabase(env.databaseUrl);
  });

  afterAll(async () => {
    await Promise.all(extraContainers.splice(0).map((c) => c.close()));
    await container?.close();
    await database?.close();
  });

  describe('happy paths', () => {
    it('creates, lists, gets, and renames an organisation with owner membership and audit logs', async () => {
      const owner = await signUpUser('Owner One', 'owner1@example.com');

      const createRes = await createOrgViaApi(owner.cookie, '  Kanchan Bake House  ');
      expect(createRes.status).toBe(201);
      const createdBody = CreateOrganisationResponseSchema.parse(await createRes.json());
      expect(createdBody.organisation.name).toBe('Kanchan Bake House');
      expect(createdBody.organisation.createdByUserId).toBe(owner.userId);

      const memberships = await database.db
        .select()
        .from(organisationMembers)
        .where(eq(organisationMembers.organisationId, createdBody.organisation.id));
      expect(memberships).toHaveLength(1);
      expect(memberships[0]).toMatchObject({
        userId: owner.userId,
        role: 'owner',
      });

      const listRes = await api.app.request('/api/v1/organisations', {
        method: 'GET',
        headers: { cookie: owner.cookie },
      });
      expect(listRes.status).toBe(200);
      const listBody = ListOrganisationsResponseSchema.parse(await listRes.json());
      expect(listBody.items).toHaveLength(1);
      expect(listBody.items[0]?.id).toBe(createdBody.organisation.id);
      expect(listBody.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      });

      const getRes = await api.app.request(`/api/v1/organisations/${createdBody.organisation.id}`, {
        method: 'GET',
        headers: { cookie: owner.cookie },
      });
      expect(getRes.status).toBe(200);
      const getBody = GetOrganisationResponseSchema.parse(await getRes.json());
      expect(getBody.organisation.name).toBe('Kanchan Bake House');

      const renameRes = await api.app.request(
        `/api/v1/organisations/${createdBody.organisation.id}`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            origin: TRUSTED_ORIGIN,
            cookie: owner.cookie,
          },
          body: JSON.stringify({ name: 'Kanchan Studio' }),
        },
      );
      expect(renameRes.status).toBe(200);
      const renameBody = RenameOrganisationResponseSchema.parse(await renameRes.json());
      expect(renameBody.organisation.name).toBe('Kanchan Studio');

      const logs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, createdBody.organisation.id));
      expect(logs.map((l) => `${l.action}:${l.outcome}`).sort()).toEqual([
        'tenancy.organisation.created:success',
        'tenancy.organisation.renamed:success',
      ]);
    });

    it('lets platform admins list, get, and rename every organisation across users', async () => {
      const clientA = await signUpUser('Client A', 'clienta@example.com');
      const clientB = await signUpUser('Client B', 'clientb@example.com');
      const admin = await signUpUser('Super Admin', 'superadmin@example.com');

      await container.platformAdmin.bootstrapSuperAdmin('superadmin@example.com');

      const resA = await createOrgViaApi(clientA.cookie, 'Alpha Org');
      const resB = await createOrgViaApi(clientB.cookie, 'Beta Org');
      expect(resA.status).toBe(201);
      expect(resB.status).toBe(201);
      const orgA = CreateOrganisationResponseSchema.parse(await resA.json()).organisation;
      const orgB = CreateOrganisationResponseSchema.parse(await resB.json()).organisation;

      const adminListRes = await api.app.request('/api/v1/organisations', {
        method: 'GET',
        headers: { cookie: admin.cookie },
      });
      expect(adminListRes.status).toBe(200);
      const adminList = ListOrganisationsResponseSchema.parse(await adminListRes.json());
      expect(adminList.items.map((o) => o.id).sort()).toEqual([orgA.id, orgB.id].sort());

      const adminGetRes = await api.app.request(`/api/v1/organisations/${orgA.id}`, {
        method: 'GET',
        headers: { cookie: admin.cookie },
      });
      expect(adminGetRes.status).toBe(200);

      const adminRenameRes = await api.app.request(`/api/v1/organisations/${orgB.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: admin.cookie,
        },
        body: JSON.stringify({ name: 'Beta Org Renamed By Admin' }),
      });
      expect(adminRenameRes.status).toBe(200);
      const renamed = RenameOrganisationResponseSchema.parse(await adminRenameRes.json());
      expect(renamed.organisation.name).toBe('Beta Org Renamed By Admin');

      const renameLogs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, orgB.id));
      expect(
        renameLogs.some(
          (l) =>
            l.action === 'tenancy.organisation.renamed' &&
            l.outcome === 'success' &&
            l.actorType === 'admin' &&
            l.actorUserId === admin.userId,
        ),
      ).toBe(true);
    });

    it('exposes all organisation routes with schemas in /api/openapi.json', async () => {
      const res = await api.app.request('/api/openapi.json', { method: 'GET' });
      expect(res.status).toBe(200);
      const doc = (await res.json()) as {
        paths: Record<string, Record<string, unknown>>;
      };

      expect(doc.paths['/api/v1/organisations']?.post).toBeDefined();
      expect(doc.paths['/api/v1/organisations']?.get).toBeDefined();
      expect(doc.paths['/api/v1/organisations/{id}']?.get).toBeDefined();
      expect(doc.paths['/api/v1/organisations/{id}']?.patch).toBeDefined();
    });
  });

  describe('edge cases', () => {
    it('allows creating a fifth organisation and refuses the sixth with ORGANISATION_LIMIT_REACHED', async () => {
      const owner = await signUpUser('Limit User', 'limit@example.com');

      for (let i = 1; i <= 5; i += 1) {
        const res = await createOrgViaApi(owner.cookie, `Workspace ${i}`);
        expect(res.status).toBe(201);
      }

      const sixthRes = await createOrgViaApi(owner.cookie, 'Workspace 6');
      expect(sixthRes.status).toBe(409);
      const errorBody = ApiErrorEnvelopeSchema.parse(await sixthRes.json());
      expect(errorBody.error.code).toBe('ORGANISATION_LIMIT_REACHED');

      const rows = await database.db
        .select()
        .from(organisations)
        .where(eq(organisations.createdByUserId, owner.userId));
      expect(rows).toHaveLength(5);

      const rejectedLogs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, 'tenancy.organisation.create.rejected'));
      expect(rejectedLogs).toHaveLength(1);
      expect(rejectedLogs[0]?.outcome).toBe('rejected');
    });

    it('paginates accurately at page boundaries and handles empty lists', async () => {
      const emptyUser = await signUpUser('Empty User', 'empty@example.com');
      const emptyRes = await api.app.request('/api/v1/organisations?page=1&limit=2', {
        method: 'GET',
        headers: { cookie: emptyUser.cookie },
      });
      expect(emptyRes.status).toBe(200);
      expect(ListOrganisationsResponseSchema.parse(await emptyRes.json())).toEqual({
        items: [],
        pagination: { page: 1, limit: 2, total: 0, totalPages: 0 },
      });

      const owner = await signUpUser('Paged User', 'paged@example.com');
      for (let i = 1; i <= 5; i += 1) {
        const res = await createOrgViaApi(owner.cookie, `Paged Org ${i}`);
        expect(res.status).toBe(201);
      }

      const page1 = ListOrganisationsResponseSchema.parse(
        await (
          await api.app.request('/api/v1/organisations?page=1&limit=2', {
            method: 'GET',
            headers: { cookie: owner.cookie },
          })
        ).json(),
      );
      expect(page1.items).toHaveLength(2);
      expect(page1.pagination).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });

      const page3 = ListOrganisationsResponseSchema.parse(
        await (
          await api.app.request('/api/v1/organisations?page=3&limit=2', {
            method: 'GET',
            headers: { cookie: owner.cookie },
          })
        ).json(),
      );
      expect(page3.items).toHaveLength(1);
      expect(page3.pagination).toEqual({ page: 3, limit: 2, total: 5, totalPages: 3 });

      const page4 = ListOrganisationsResponseSchema.parse(
        await (
          await api.app.request('/api/v1/organisations?page=4&limit=2', {
            method: 'GET',
            headers: { cookie: owner.cookie },
          })
        ).json(),
      );
      expect(page4.items).toEqual([]);
      expect(page4.pagination).toEqual({ page: 4, limit: 2, total: 5, totalPages: 3 });
    });

    it('treats rename to the same name as a noop and supports Unicode names', async () => {
      const owner = await signUpUser('Unicode Owner', 'unicode@example.com');
      const createRes = await createOrgViaApi(owner.cookie, 'Dhaka Studio');
      const org = CreateOrganisationResponseSchema.parse(await createRes.json()).organisation;

      const noopRes = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: owner.cookie,
        },
        body: JSON.stringify({ name: '  Dhaka Studio  ' }),
      });
      expect(noopRes.status).toBe(200);
      const noopBody = RenameOrganisationResponseSchema.parse(await noopRes.json());
      expect(noopBody.organisation.name).toBe('Dhaka Studio');

      const unicodeRes = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: owner.cookie,
        },
        body: JSON.stringify({ name: 'ঢাকা স্টুডিও 🚀' }),
      });
      expect(unicodeRes.status).toBe(200);
      const unicodeBody = RenameOrganisationResponseSchema.parse(await unicodeRes.json());
      expect(unicodeBody.organisation.name).toBe('ঢাকা স্টুডিও 🚀');

      const logs = await database.db.select().from(auditLogs).where(eq(auditLogs.targetId, org.id));
      expect(
        logs.some((l) => l.action === 'tenancy.organisation.renamed' && l.outcome === 'noop'),
      ).toBe(true);
      expect(
        logs.some((l) => l.action === 'tenancy.organisation.renamed' && l.outcome === 'success'),
      ).toBe(true);
    });

    it('rate-limits organisation creation per user when enabled', async () => {
      const rateLimitedContainer = createContainer(env, {
        defaultRequirePlatformMfa: false,
        organisationCreateRateLimit: {
          enabled: true,
          windowMs: 60_000,
          maxRequests: 2,
        },
      });
      extraContainers.push(rateLimitedContainer);
      const rateLimitedApi = createApiApp(rateLimitedContainer);

      const userA = await signUpUser('Rate User A', 'ratea@example.com');
      const userB = await signUpUser('Rate User B', 'rateb@example.com');

      expect((await createOrgViaApi(userA.cookie, 'Rate A 1', rateLimitedApi.app)).status).toBe(
        201,
      );
      expect((await createOrgViaApi(userA.cookie, 'Rate A 2', rateLimitedApi.app)).status).toBe(
        201,
      );

      const thirdA = await createOrgViaApi(userA.cookie, 'Rate A 3', rateLimitedApi.app);
      expect(thirdA.status).toBe(429);
      const errBody = ApiErrorEnvelopeSchema.parse(await thirdA.json());
      expect(errBody.error.code).toBe('RATE_LIMITED');

      // Another user has an independent bucket
      expect((await createOrgViaApi(userB.cookie, 'Rate B 1', rateLimitedApi.app)).status).toBe(
        201,
      );
    });
  });

  describe('error cases', () => {
    it('returns 401 UNAUTHORIZED for unauthenticated requests to all organisation endpoints', async () => {
      const fakeId = generateId();

      const postRes = await api.app.request('/api/v1/organisations', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
        body: JSON.stringify({ name: 'Unauth Org' }),
      });
      expect(postRes.status).toBe(401);

      const listRes = await api.app.request('/api/v1/organisations', { method: 'GET' });
      expect(listRes.status).toBe(401);

      const getRes = await api.app.request(`/api/v1/organisations/${fakeId}`, { method: 'GET' });
      expect(getRes.status).toBe(401);

      const patchRes = await api.app.request(`/api/v1/organisations/${fakeId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
        body: JSON.stringify({ name: 'New Name' }),
      });
      expect(patchRes.status).toBe(401);
    });

    it('returns 404 NOT_FOUND when accessing or renaming another user organisation', async () => {
      const owner = await signUpUser('Owner X', 'ownerx@example.com');
      const stranger = await signUpUser('Stranger Y', 'strangery@example.com');

      const createRes = await createOrgViaApi(owner.cookie, 'Secret Org');
      const org = CreateOrganisationResponseSchema.parse(await createRes.json()).organisation;

      const getRes = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'GET',
        headers: { cookie: stranger.cookie },
      });
      expect(getRes.status).toBe(404);
      expect(ApiErrorEnvelopeSchema.parse(await getRes.json()).error.code).toBe('NOT_FOUND');

      const patchRes = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: stranger.cookie,
        },
        body: JSON.stringify({ name: 'Hijacked' }),
      });
      expect(patchRes.status).toBe(404);
      expect(ApiErrorEnvelopeSchema.parse(await patchRes.json()).error.code).toBe('NOT_FOUND');
    });

    it('allows a member to read but rejects member rename with 403 FORBIDDEN and audits it', async () => {
      const owner = await signUpUser('Owner M', 'ownerm@example.com');
      const member = await signUpUser('Member M', 'memberm@example.com');

      const createRes = await createOrgViaApi(owner.cookie, 'Team Org');
      const org = CreateOrganisationResponseSchema.parse(await createRes.json()).organisation;

      await database.db.insert(organisationMembers).values({
        id: generateId(),
        organisationId: org.id,
        userId: member.userId,
        role: 'member',
      });

      const getRes = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'GET',
        headers: { cookie: member.cookie },
      });
      expect(getRes.status).toBe(200);

      const patchRes = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: member.cookie,
        },
        body: JSON.stringify({ name: 'Member Attempt' }),
      });
      expect(patchRes.status).toBe(403);
      expect(ApiErrorEnvelopeSchema.parse(await patchRes.json()).error.code).toBe('FORBIDDEN');

      const rejectedLogs = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, 'tenancy.organisation.rename.rejected'));
      expect(rejectedLogs).toHaveLength(1);
      expect(rejectedLogs[0]).toMatchObject({
        actorUserId: member.userId,
        outcome: 'rejected',
        targetId: org.id,
      });
    });

    it('returns 400 VALIDATION_ERROR for blank/oversized names and invalid UUID params', async () => {
      const owner = await signUpUser('Val User', 'val@example.com');
      const createRes = await createOrgViaApi(owner.cookie, 'Valid Org');
      const org = CreateOrganisationResponseSchema.parse(await createRes.json()).organisation;

      const blankCreate = await createOrgViaApi(owner.cookie, '   ');
      expect(blankCreate.status).toBe(400);

      const oversizedCreate = await createOrgViaApi(owner.cookie, 'a'.repeat(201));
      expect(oversizedCreate.status).toBe(400);

      const blankRename = await api.app.request(`/api/v1/organisations/${org.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: owner.cookie,
        },
        body: JSON.stringify({ name: '' }),
      });
      expect(blankRename.status).toBe(400);

      const badUuidGet = await api.app.request('/api/v1/organisations/not-a-uuid', {
        method: 'GET',
        headers: { cookie: owner.cookie },
      });
      expect(badUuidGet.status).toBe(400);

      const badUuidPatch = await api.app.request('/api/v1/organisations/not-a-uuid', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: owner.cookie,
        },
        body: JSON.stringify({ name: 'Valid' }),
      });
      expect(badUuidPatch.status).toBe(400);
    });
  });
});
