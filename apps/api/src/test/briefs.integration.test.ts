import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  briefs,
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

interface BriefResponseBody {
  brief: {
    id: string;
    organisationId: string;
    campaignId: string;
    version: number;
    status: string;
    businessName: string;
    offer: string;
    goal: string;
    audience: {
      areas: string[];
      ageRange: { min: number; max: number };
      interests: string[];
    };
    budget: number;
    durationDays: number;
    keyMessage: string;
    tone: string;
    createdByUserId: string | null;
    staffApprovedByUserId: string | null;
    staffApprovedAt: string | null;
    clientDecision: 'approved' | 'changes_requested' | null;
    clientDecidedByUserId: string | null;
    clientDecidedAt: string | null;
    clientComment: string | null;
  };
}

describe('briefs PostgreSQL HTTP integration', () => {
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
    const email = `briefs-${generateId()}@example.com`;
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
        grantedReason: 'briefs integration test',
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
    await database.db.delete(briefs);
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

  describe('deterministic generation and concurrency', () => {
    it('generates v1 deterministically on a blank campaign and serializes concurrent generate calls', async () => {
      const owner = await signUpUser('Blank Owner');
      const staff = await signUpUser('Nusrat Jahan', 'platform_admin');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Padma Pottery',
        createdByUserId: owner.id,
      });

      const campRes = await api.app.request(`/api/v1/organisations/${org.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(owner.cookie),
        body: JSON.stringify({ name: 'Blank Campaign' }),
      });
      expect(campRes.status).toBe(201);
      const { campaign } = (await campRes.json()) as { campaign: { id: string } };

      // Client user cannot generate brief
      const clientGen = await api.app.request(`/api/v1/organisations/${org.id}/briefs`, {
        method: 'POST',
        headers: authHeaders(owner.cookie),
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      expect(clientGen.status).toBe(403);

      // Without client facts, generateBrief returns 409 listing all 5 missing facts
      const missingRes = await api.app.request(`/api/v1/organisations/${org.id}/briefs`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      expect(missingRes.status).toBe(409);
      const missingBody = (await missingRes.json()) as {
        error: { code: string; details?: Array<{ path: string; code?: string }> };
      };
      expect(missingBody.error.code).toBe('CONFLICT');
      expect(missingBody.error.details?.map((d) => d.path)).toEqual([
        'offer',
        'goal',
        'areas',
        'budget',
        'duration',
      ]);

      await api.app.request(`/api/v1/organisations/${org.id}/client-facts`, {
        method: 'PATCH',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          primaryOffer: 'Handcrafted terracotta dinnerware',
          primaryObjective: 'Drive wholesale and retail inbox orders',
          location: 'Rajshahi, Bogura',
          totalBudget: 3_000_000,
          targetDuration: '2 weeks',
        }),
      });

      // Concurrent generateBrief requests serialize via advisory lock: one 201, one 409
      const [r1, r2] = await Promise.all([
        api.app.request(`/api/v1/organisations/${org.id}/briefs`, {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ campaignId: campaign.id }),
        }),
        api.app.request(`/api/v1/organisations/${org.id}/briefs`, {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ campaignId: campaign.id }),
        }),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const createdRes = r1.status === 201 ? r1 : r2;
      const body = (await createdRes.json()) as BriefResponseBody;
      expect(body.brief.version).toBe(1);
      expect(body.brief.status).toBe('staff_review');
      expect(body.brief.businessName).toBe('Padma Pottery');
      expect(body.brief.budget).toBe(3_000_000);
      expect(body.brief.durationDays).toBe(14);
      expect(JSON.stringify(body.brief)).not.toMatch(/Kanchan|Bake House|Dhanmondi/i);
    });

    it('uses ClientFacts, and never a knowledge fact, when generating v1', async () => {
      const owner = await signUpUser('Facts Owner');
      const staff = await signUpUser('Tanvir Ahmed', 'platform_admin');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Sreemangal Leaf',
        createdByUserId: owner.id,
      });

      await api.app.request(`/api/v1/organisations/${org.id}/client-facts`, {
        method: 'PATCH',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          companyName: 'Sreemangal Leaf Tea',
          primaryOffer: 'Organic tea gift tins from BDT 950',
          primaryObjective: 'Boost Eid corporate gift orders',
          location: 'Dhaka, Sylhet',
          ageRange: '25-50',
          keyFeatures: ['Single-estate', 'Tin packaging'],
          totalBudget: 2_000_000,
          targetDuration: '3 weeks',
          brandVoice: 'Calm and heritage-proud',
        }),
      });

      await api.app.request(`/api/v1/organisations/${org.id}/knowledge-facts`, {
        method: 'POST',
        headers: authHeaders(owner.cookie),
        body: JSON.stringify({ statement: 'Budget and duration: ৳20,000 for 21 days' }),
      });

      const campRes = await api.app.request(`/api/v1/organisations/${org.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(owner.cookie),
        body: JSON.stringify({ name: 'Eid Gift Launch' }),
      });
      const { campaign } = (await campRes.json()) as { campaign: { id: string } };

      const genRes = await api.app.request(`/api/v1/organisations/${org.id}/briefs`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      expect(genRes.status).toBe(201);
      const { brief } = (await genRes.json()) as BriefResponseBody;
      expect(brief.businessName).toBe('Sreemangal Leaf Tea');
      expect(brief.offer).toBe('Organic tea gift tins from BDT 950');
      expect(brief.goal).toBe('Boost Eid corporate gift orders');
      expect(brief.audience).toEqual({
        areas: ['Dhaka', 'Sylhet'],
        ageRange: { min: 25, max: 50 },
        interests: ['Single-estate', 'Tin packaging'],
      });
      expect(brief.budget).toBe(2_000_000);
      expect(brief.durationDays).toBe(21);
      expect(brief.keyMessage).toBe('Organic tea gift tins from BDT 950');
      expect(brief.tone).toBe('Calm and heritage-proud');
    });
  });

  describe('Q1 visibility, D6 two-sided approval workflow, and cross-tenant isolation', () => {
    it('enforces Q1 visibility, staff internal/client_review approval, client change requests creating immutable v2, final approval advancing stage & knowledge facts, and cross-tenant 404', async () => {
      const ownerA = await signUpUser('Owner A');
      const memberA = await signUpUser('Member A');
      const ownerB = await signUpUser('Owner B');
      const staff = await signUpUser('Nusrat Jahan', 'platform_admin');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Kanchan Bake House', createdByUserId: ownerA.id },
      );
      await database.db.insert(organisationMembers).values({
        id: generateId(),
        organisationId: orgA.id,
        userId: memberA.id,
        role: 'member',
      });

      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Karnafuli Leather', createdByUserId: ownerB.id },
      );

      const campARes = await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(ownerA.cookie),
        body: JSON.stringify({ name: 'Winter Cakes' }),
      });
      const { campaign: campA } = (await campARes.json()) as { campaign: { id: string } };

      await api.app.request(`/api/v1/organisations/${orgA.id}/client-facts`, {
        method: 'PATCH',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          primaryOffer: 'Custom celebration cakes',
          primaryObjective: 'More orders via messages',
          location: 'Dhanmondi, Lalmatia',
          totalBudget: 3_000_000,
          targetDuration: '14 days',
        }),
      });

      const genRes = await api.app.request(`/api/v1/organisations/${orgA.id}/briefs`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({ campaignId: campA.id }),
      });
      expect(genRes.status).toBe(201);
      const { brief: v1 } = (await genRes.json()) as BriefResponseBody;

      // Q1: client owner and member CANNOT see staff_review brief via any read or mutation route
      const latestHiddenRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/campaigns/${campA.id}/brief`,
        {
          headers: authHeaders(ownerA.cookie, false),
        },
      );
      expect(await latestHiddenRes.json()).toEqual({ brief: null });

      const listHiddenRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/briefs?campaignId=${campA.id}`,
        {
          headers: authHeaders(memberA.cookie, false),
        },
      );
      expect(await listHiddenRes.json()).toEqual({ items: [], total: 0 });
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v1.id}`, {
            headers: authHeaders(ownerA.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v1.id}/approve`, {
            method: 'POST',
            headers: authHeaders(ownerA.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Platform staff sees v1 in staff_review and performs internal sign-off first
      const staffInternalRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/briefs/${v1.id}/approve`,
        {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ internalOnly: true }),
        },
      );
      expect(staffInternalRes.status).toBe(200);
      const { brief: v1Internal } = (await staffInternalRes.json()) as BriefResponseBody;
      expect(v1Internal.status).toBe('staff_review');
      expect(v1Internal.staffApprovedByUserId).toBe(staff.id);
      expect(v1Internal.staffApprovedAt).not.toBeNull();

      // Still hidden from clients while status is staff_review
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v1.id}`, {
            headers: authHeaders(ownerA.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Staff sends brief to client_review (empty POST body supported)
      const staffSendRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/briefs/${v1.id}/approve`,
        {
          method: 'POST',
          headers: authHeaders(staff.cookie, false),
        },
      );
      expect(staffSendRes.status).toBe(200);
      const { brief: v1ClientReview } = (await staffSendRes.json()) as BriefResponseBody;
      expect(v1ClientReview.status).toBe('client_review');

      // Staff cannot request changes (403)
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/briefs/${v1.id}/request-changes`,
            {
              method: 'POST',
              headers: authHeaders(staff.cookie),
              body: JSON.stringify({ comment: 'Staff cannot call this' }),
            },
          )
        ).status,
      ).toBe(403);

      // Cross-tenant isolation: Owner B receives 404 for Org A's brief & campaign brief endpoints
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v1.id}`, {
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/campaigns/${campA.id}/brief`, {
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgB.id}/briefs/${v1.id}`, {
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Client cannot send internalOnly: true
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v1.id}/approve`, {
            method: 'POST',
            headers: authHeaders(ownerA.cookie),
            body: JSON.stringify({ internalOnly: true }),
          })
        ).status,
      ).toBe(403);

      // Member of Org A requests changes on v1 -> v1 becomes changes_requested, immutable v2 created in staff_review
      const changesRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/briefs/${v1.id}/request-changes`,
        {
          method: 'POST',
          headers: authHeaders(memberA.cookie),
          body: JSON.stringify({ comment: 'Please include Eid cookie gift boxes.' }),
        },
      );
      expect(changesRes.status).toBe(200);
      const changesBody = (await changesRes.json()) as {
        brief: BriefResponseBody['brief'];
        nextVersion: BriefResponseBody['brief'];
      };
      expect(changesBody.brief.status).toBe('changes_requested');
      expect(changesBody.brief.clientDecision).toBe('changes_requested');
      expect(changesBody.brief.clientComment).toBe('Please include Eid cookie gift boxes.');
      expect(changesBody.nextVersion.version).toBe(2);
      expect(changesBody.nextVersion.status).toBe('staff_review');
      expect(changesBody.nextVersion.keyMessage).not.toContain(
        'Please include Eid cookie gift boxes.',
      );
      expect(changesBody.nextVersion.keyMessage).not.toContain('Revised per feedback');

      const v2 = changesBody.nextVersion;

      // Q1: Client still only sees v1 in list/latest until staff approves v2 for client_review
      const clientListWhileV2InStaffReview = (await (
        await api.app.request(`/api/v1/organisations/${orgA.id}/briefs?campaignId=${campA.id}`, {
          headers: authHeaders(ownerA.cookie, false),
        })
      ).json()) as { items: BriefResponseBody['brief'][]; total: number };
      expect(clientListWhileV2InStaffReview.total).toBe(1);
      expect(clientListWhileV2InStaffReview.items[0]?.id).toBe(v1.id);

      // Staff sees both v1 and v2 (ascending version order)
      const staffList = (await (
        await api.app.request(`/api/v1/organisations/${orgA.id}/briefs?campaignId=${campA.id}`, {
          headers: authHeaders(staff.cookie, false),
        })
      ).json()) as { items: BriefResponseBody['brief'][]; total: number };
      expect(staffList.items.map((b) => b.version)).toEqual([1, 2]);

      // Staff sends v2 to client_review
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v2.id}/approve`, {
            method: 'POST',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({}),
          })
        ).status,
      ).toBe(200);

      // Owner A approves v2 -> brief is approved, campaign stage advances to 'plan', brief knowledge fact is created
      const clientApproveRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/briefs/${v2.id}/approve`,
        {
          method: 'POST',
          headers: authHeaders(ownerA.cookie),
          body: JSON.stringify({}),
        },
      );
      expect(clientApproveRes.status).toBe(200);
      const { brief: v2Approved } = (await clientApproveRes.json()) as BriefResponseBody;
      expect(v2Approved.status).toBe('approved');
      expect(v2Approved.clientDecision).toBe('approved');

      // Re-approving an approved brief is rejected with 409
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/briefs/${v2.id}/approve`, {
            method: 'POST',
            headers: authHeaders(ownerA.cookie),
            body: JSON.stringify({}),
          })
        ).status,
      ).toBe(409);

      // Campaign advanced from 'brief' to 'plan'
      const campAfterRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/campaigns/${campA.id}`,
        { headers: authHeaders(ownerA.cookie, false) },
      );
      const { campaign: campAfter } = (await campAfterRes.json()) as {
        campaign: { stage: string; step: string };
      };
      expect(campAfter.stage).toBe('plan');
      expect(campAfter.step).toBe('budget');

      // KnowledgeFact with source='brief' created automatically
      const kfRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/knowledge-facts?campaignId=${campA.id}`,
        { headers: authHeaders(ownerA.cookie, false) },
      );
      const kfBody = (await kfRes.json()) as {
        items: Array<{ source: string; statement: string; campaignId: string | null }>;
      };
      expect(kfBody.items).toHaveLength(1);
      expect(kfBody.items[0]?.source).toBe('brief');
      expect(kfBody.items[0]?.campaignId).toBe(campA.id);
      expect(kfBody.items[0]?.statement).toContain('Approved campaign brief v2');

      // Audit logs persisted for generation, approvals, and change request
      const logs = await database.db.select().from(auditLogs);
      expect(logs.map((l) => l.action)).toEqual(
        expect.arrayContaining([
          'briefs.generated',
          'briefs.staff_approved',
          'briefs.changes_requested',
          'briefs.client_approved',
        ]),
      );
    });

    it('keeps our own approval record out of the next campaign brief', async () => {
      const owner = await signUpUser('Repeat Owner');
      const staff = await signUpUser('Repeat Staff', 'platform_admin');
      const { organisation } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Padma Pottery',
        createdByUserId: owner.id,
      });
      const base = `/api/v1/organisations/${organisation.id}`;
      const post = (cookie: string, path: string, body: unknown) =>
        api.app.request(`${base}${path}`, {
          method: 'POST',
          headers: authHeaders(cookie),
          body: JSON.stringify(body),
        });
      const facts = await api.app.request(`${base}/client-facts`, {
        method: 'PATCH',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          primaryOffer: 'Clay dinner sets',
          primaryObjective: 'More WhatsApp orders',
          location: 'Khulna',
          totalBudget: 1_500_000,
          targetDuration: '14 days',
        }),
      });
      expect(facts.status).toBe(200);

      const generateBriefFor = async (name: string) => {
        const created = await post(owner.cookie, '/campaigns', { name });
        const { campaign } = (await created.json()) as { campaign: { id: string } };
        const res = await post(staff.cookie, '/briefs', { campaignId: campaign.id });
        expect(res.status).toBe(201);
        return ((await res.json()) as BriefResponseBody).brief;
      };

      const first = await generateBriefFor('First campaign');
      for (const cookie of [staff.cookie, owner.cookie]) {
        expect((await post(cookie, `/briefs/${first.id}/approve`, {})).status).toBe(200);
      }
      const recorded = await api.app.request(`${base}/knowledge-facts`, {
        headers: authHeaders(owner.cookie, false),
      });
      expect(JSON.stringify(await recorded.json())).toContain('Approved campaign brief v1');

      const second = await generateBriefFor('Second campaign');
      expect(second.keyMessage).toBe('Clay dinner sets');
      expect(JSON.stringify(second)).not.toContain('Approved campaign brief');
    });
  });

  describe('transaction atomicity and OpenAPI docs', () => {
    it('rolls back campaign stage and knowledge facts if audit write fails during client approval', async () => {
      const owner = await signUpUser('Rollback Owner');
      const staff = await signUpUser('Rollback Staff', 'platform_admin');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Rollback Org',
        createdByUserId: owner.id,
      });

      const campRes = await api.app.request(`/api/v1/organisations/${org.id}/campaigns`, {
        method: 'POST',
        headers: authHeaders(owner.cookie),
        body: JSON.stringify({ name: 'Atomic Campaign' }),
      });
      const { campaign } = (await campRes.json()) as { campaign: { id: string } };

      await api.app.request(`/api/v1/organisations/${org.id}/client-facts`, {
        method: 'PATCH',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          primaryOffer: 'Organic skincare bundle',
          primaryObjective: 'Increase online orders',
          location: 'Chattogram',
          totalBudget: 2_000_000,
          targetDuration: '14 days',
        }),
      });

      const genRes = await api.app.request(`/api/v1/organisations/${org.id}/briefs`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      const { brief } = (await genRes.json()) as BriefResponseBody;

      await api.app.request(`/api/v1/organisations/${org.id}/briefs/${brief.id}/approve`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({}),
      });

      let failNextAudit = false;
      const realAudit = container.auditLog;
      const failingAuditLog: AuditLogPort = {
        async append(entry, tx) {
          if (failNextAudit && entry.outcome === 'success') {
            throw new Error('simulated brief audit failure');
          }
          await realAudit.append(entry, tx);
        },
      };

      const failingContainer = createContainer(env, {
        mailer: noopMailer,
        auditLog: failingAuditLog,
      });
      const failingApi = createApiApp(failingContainer);

      try {
        failNextAudit = true;

        const failedApprove = await failingApi.app.request(
          `/api/v1/organisations/${org.id}/briefs/${brief.id}/approve`,
          {
            method: 'POST',
            headers: authHeaders(owner.cookie),
            body: JSON.stringify({}),
          },
        );
        expect(failedApprove.status).toBe(500);

        const failedChanges = await failingApi.app.request(
          `/api/v1/organisations/${org.id}/briefs/${brief.id}/request-changes`,
          {
            method: 'POST',
            headers: authHeaders(owner.cookie),
            body: JSON.stringify({ comment: 'Should roll back v2 too' }),
          },
        );
        expect(failedChanges.status).toBe(500);

        // Verify brief stayed in client_review, no v2 was created, campaign remained 'brief', zero 'brief' knowledge facts
        const [briefRow] = await database.db.select().from(briefs).where(eq(briefs.id, brief.id));
        expect(briefRow?.status).toBe('client_review');
        expect(briefRow?.clientDecision).toBeNull();

        const allBriefs = await database.db
          .select()
          .from(briefs)
          .where(eq(briefs.campaignId, campaign.id));
        expect(allBriefs).toHaveLength(1);

        const [campRow] = await database.db
          .select()
          .from(campaigns)
          .where(eq(campaigns.id, campaign.id));
        expect(campRow?.stage).toBe('brief');

        const kfs = await database.db
          .select()
          .from(knowledgeFacts)
          .where(eq(knowledgeFacts.campaignId, campaign.id));
        expect(kfs).toHaveLength(0);
      } finally {
        await failingContainer.close();
      }
    });

    it('exposes Briefs paths in /api/openapi.json and rejects unauthenticated requests', async () => {
      const dummyId = generateId();
      expect(
        (await api.app.request(`/api/v1/organisations/${dummyId}/briefs?campaignId=${dummyId}`))
          .status,
      ).toBe(401);
      expect(
        (await api.app.request(`/api/v1/organisations/${dummyId}/campaigns/${dummyId}/brief`))
          .status,
      ).toBe(401);

      const docRes = await api.app.request('/api/openapi.json');
      expect(docRes.status).toBe(200);
      const doc = (await docRes.json()) as { paths: Record<string, unknown> };
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/organisations/{id}/briefs',
          '/api/v1/organisations/{id}/briefs/{briefId}',
          '/api/v1/organisations/{id}/briefs/{briefId}/approve',
          '/api/v1/organisations/{id}/briefs/{briefId}/request-changes',
          '/api/v1/organisations/{id}/campaigns/{campaignId}/brief',
        ]),
      );
    });
  });
});
