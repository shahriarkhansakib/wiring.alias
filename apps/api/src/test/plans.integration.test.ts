import { PLAN_MAX_AMOUNT_POISHA } from '@alias/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  briefs,
  budgetPlans,
  campaigns,
  clientFacts,
  knowledgeFacts,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  session,
  user,
} from '../db/schema.js';
import type { OrganisationScope, PlatformRoleKey } from '../modules/authz/index.js';
import { createDrizzlePlanRepository } from '../modules/plans/infrastructure/plan-repository.js';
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

describe('plans PostgreSQL HTTP integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: TRUSTED_ORIGIN,
    WEB_ORIGIN: TRUSTED_ORIGIN,
    TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
    LOG_LEVEL: 'silent',
  });

  const noopMailer: MailerPort = { async sendEmail() {} };
  let container: AppContainer;
  let database: TestDatabase;
  let api: ReturnType<typeof createApiApp>;

  function headers(cookie: string, withJson = true): Record<string, string> {
    return {
      cookie,
      origin: TRUSTED_ORIGIN,
      ...(withJson ? { 'content-type': 'application/json' } : {}),
    };
  }

  async function signUpUser(name: string, platformRole?: PlatformRoleKey) {
    const email = `plans-${generateId()}@example.com`;
    const res = await api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
      body: JSON.stringify({ name, email, password: 'StrongPassword123!' }),
    });
    expect(res.status).toBe(200);
    const cookie = extractCookiePairs(res);
    const { user: signedUp } = (await res.json()) as { user: { id: string } };
    if (platformRole) {
      const role = await container.authz.authorizationRepository.findRoleByKey(platformRole);
      if (!role) throw new Error(`Missing seeded role: ${platformRole}`);
      await container.authz.authorizationRepository.createPlatformRoleAssignment({
        userId: signedUp.id,
        roleId: role.id,
        roleKey: platformRole,
        grantedByUserId: null,
        grantedReason: 'plans integration test',
      });
      await enrolInTwoFactor(database, signedUp.id);
    }
    return { id: signedUp.id, cookie };
  }

  async function seedCampaignWithBrief(
    clientCookie: string,
    staffCookie: string,
    opts: {
      orgName?: string;
      campaignName?: string;
      approved?: boolean;
      budget?: number;
      startedAt?: Date;
    } = {},
  ) {
    const orgRes = await api.app.request('/api/v1/organisations', {
      method: 'POST',
      headers: headers(clientCookie),
      body: JSON.stringify({ name: opts.orgName ?? 'Kanchan Bake House' }),
    });
    expect(orgRes.status).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: { id: string } };

    const campRes = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
      method: 'POST',
      headers: headers(clientCookie),
      body: JSON.stringify({ name: opts.campaignName ?? 'Eid Cakes' }),
    });
    expect(campRes.status).toBe(201);
    const { campaign } = (await campRes.json()) as { campaign: { id: string } };

    if (opts.startedAt) {
      await database.db
        .update(campaigns)
        .set({ startedAt: opts.startedAt })
        .where(eq(campaigns.id, campaign.id));
    }
    await api.app.request(`/api/v1/organisations/${organisation.id}/client-facts`, {
      method: 'PATCH',
      headers: headers(staffCookie),
      body: JSON.stringify({
        primaryOffer: 'Artisan product bundle',
        primaryObjective: 'Drive WhatsApp and Messenger inquiries',
        location: 'Chattogram, Sylhet',
        totalBudget: opts.budget ?? 3_000_000,
        targetDuration: '14 days',
      }),
    });

    const genBrief = await api.app.request(`/api/v1/organisations/${organisation.id}/briefs`, {
      method: 'POST',
      headers: headers(staffCookie),
      body: JSON.stringify({ campaignId: campaign.id }),
    });
    expect(genBrief.status).toBe(201);
    const { brief } = (await genBrief.json()) as { brief: { id: string } };

    if (opts.approved !== false) {
      await api.app.request(`/api/v1/organisations/${organisation.id}/briefs/${brief.id}/approve`, {
        method: 'POST',
        headers: headers(staffCookie),
        body: '{}',
      });
      await api.app.request(`/api/v1/organisations/${organisation.id}/briefs/${brief.id}/approve`, {
        method: 'POST',
        headers: headers(clientCookie),
        body: '{}',
      });
    }

    return { orgId: organisation.id, campaignId: campaign.id, briefId: brief.id };
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
    api = createApiApp(container);
  });

  beforeEach(async () => {
    await database.db.delete(auditLogs);
    await database.db.delete(budgetPlans);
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
    await container?.close();
    await database?.close();
  });

  describe('happy paths', () => {
    it('generates v1 plan with audit log, Unicode text, Q1 visibility toggle, and hasApprovedForCampaign check', async () => {
      const staff = await signUpUser('Nusrat Jahan', 'platform_admin');
      const client = await signUpUser('Farzana');
      const { orgId, campaignId } = await seedCampaignWithBrief(client.cookie, staff.cookie, {
        orgName: 'কাঁচান বেক হাউস',
      });

      const genRes = await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
        method: 'POST',
        headers: headers(staff.cookie),
        body: JSON.stringify({ campaignId }),
      });
      expect(genRes.status).toBe(201);
      const { plan } = (await genRes.json()) as {
        plan: {
          id: string;
          status: string;
          totalPoisha: number;
          allocations: { placement: string; amount: number }[];
          researchSummary: { points: string[] };
        };
      };
      expect(plan.status).toBe('staff_review');
      expect(plan.totalPoisha).toBe(3_000_000);
      expect(plan.allocations).toEqual([
        { placement: 'facebook_feed', amount: 1_500_000 },
        { placement: 'instagram_feed', amount: 900_000 },
        { placement: 'stories', amount: 600_000 },
      ]);
      expect(plan.researchSummary.points[0]).toContain('কাঁচান বেক হাউস');

      // Audit log written and campaign stage remains 'plan'.
      const audits = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, 'plans.generated'));
      expect(audits).toHaveLength(1);
      expect(audits[0]?.targetId).toBe(plan.id);
      const [campRow] = await database.db
        .select()
        .from(campaigns)
        .where(eq(campaigns.id, campaignId));
      expect(campRow?.stage).toBe('plan');

      // Staff sees plan; client sees nothing while staff_review.
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}`, {
            headers: headers(staff.cookie, false),
          })
        ).status,
      ).toBe(200);
      const clientListHidden = await (
        await api.app.request(`/api/v1/organisations/${orgId}/plans?campaignId=${campaignId}`, {
          headers: headers(client.cookie, false),
        })
      ).json();
      expect(clientListHidden).toEqual({ items: [], total: 0 });
      expect(
        await (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/plan`, {
            headers: headers(client.cookie, false),
          })
        ).json(),
      ).toEqual({ plan: null });
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}`, {
            headers: headers(client.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Forced client_review becomes visible to client; hasApprovedForCampaign toggles on 'approved'.
      const repo = createDrizzlePlanRepository(database.db);
      const scope = { organisationId: orgId } as OrganisationScope;
      expect(await repo.hasApprovedForCampaign(scope, campaignId)).toBe(false);

      await database.db
        .update(budgetPlans)
        .set({ status: 'client_review' })
        .where(eq(budgetPlans.id, plan.id));
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}`, {
            headers: headers(client.cookie, false),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          (await (
            await api.app.request(`/api/v1/organisations/${orgId}/plans?campaignId=${campaignId}`, {
              headers: headers(client.cookie, false),
            })
          ).json()) as { total: number }
        ).total,
      ).toBe(1);

      await database.db
        .update(budgetPlans)
        .set({ status: 'approved' })
        .where(eq(budgetPlans.id, plan.id));
      expect(await repo.hasApprovedForCampaign(scope, campaignId)).toBe(true);
    });

    it('approves full flow (staff approve, client approve advancing stage to creatives, reload, audit logs, and hasApprovedBudgetPlan)', async () => {
      const staff = await signUpUser('Nusrat Jahan', 'platform_admin');
      const client = await signUpUser('Farzana');
      const { orgId, campaignId } = await seedCampaignWithBrief(client.cookie, staff.cookie);
      const scope = { organisationId: orgId } as OrganisationScope;

      const { plan: v1 } = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ campaignId }),
        })
      ).json()) as { plan: { id: string; status: string } };
      expect(await container.plans.hasApprovedBudgetPlan(scope, campaignId)).toBe(false);

      const internalRes = await api.app.request(
        `/api/v1/organisations/${orgId}/plans/${v1.id}/approve`,
        {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ internalOnly: true }),
        },
      );
      expect(internalRes.status).toBe(200);
      expect(((await internalRes.json()) as { plan: { status: string } }).plan.status).toBe(
        'staff_review',
      );

      const sendRes = await api.app.request(
        `/api/v1/organisations/${orgId}/plans/${v1.id}/approve`,
        {
          method: 'POST',
          headers: headers(staff.cookie, false),
        },
      );
      expect(sendRes.status).toBe(200);
      expect(((await sendRes.json()) as { plan: { status: string } }).plan.status).toBe(
        'client_review',
      );

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
            method: 'POST',
            headers: headers(client.cookie),
            body: JSON.stringify({ internalOnly: true }),
          })
        ).status,
      ).toBe(403);

      const approveRes = await api.app.request(
        `/api/v1/organisations/${orgId}/plans/${v1.id}/approve`,
        { method: 'POST', headers: headers(client.cookie), body: '{}' },
      );
      expect(approveRes.status).toBe(200);
      expect(((await approveRes.json()) as { plan: { status: string } }).plan.status).toBe(
        'approved',
      );

      // Re-approving or staff-approving an approved plan gives 409.
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
            method: 'POST',
            headers: headers(client.cookie),
            body: '{}',
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: '{}',
          })
        ).status,
      ).toBe(409);

      const reloadedCamp = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}`, {
          headers: headers(client.cookie, false),
        })
      ).json()) as { campaign: { stage: string; step: string } };
      expect(reloadedCamp.campaign).toMatchObject({ stage: 'creatives', step: 'creatives' });
      const reloadedPlan = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/plan`, {
          headers: headers(client.cookie, false),
        })
      ).json()) as { plan: { status: string } | null };
      expect(reloadedPlan.plan?.status).toBe('approved');
      expect(await container.plans.hasApprovedBudgetPlan(scope, campaignId)).toBe(true);

      const actions = (await database.db.select().from(auditLogs)).map((l) => l.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          'plans.generated',
          'plans.staff_approved',
          'plans.client_approved',
        ]),
      );

      const doc = (await (await api.app.request('/api/openapi.json')).json()) as {
        paths: Record<string, unknown>;
      };
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/organisations/{id}/plans/{planId}/approve',
          '/api/v1/organisations/{id}/plans/{planId}/request-changes',
        ]),
      );
    });

    it('enforces Q1 visibility across request-changes revisions (v1 changes_requested visible, v2 staff_review hidden until staff approve)', async () => {
      const staff = await signUpUser('Nusrat Jahan', 'platform_admin');
      const client = await signUpUser('Farzana');
      const { orgId, campaignId } = await seedCampaignWithBrief(client.cookie, staff.cookie);

      const { plan: v1 } = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ campaignId }),
        })
      ).json()) as { plan: { id: string } };

      await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
        method: 'POST',
        headers: headers(staff.cookie),
        body: '{}',
      });

      const fullComment = 'Shift more budget to Stories for evening cake buyers.';
      const chgRes = await api.app.request(
        `/api/v1/organisations/${orgId}/plans/${v1.id}/request-changes`,
        {
          method: 'POST',
          headers: headers(client.cookie),
          body: JSON.stringify({ comment: fullComment }),
        },
      );
      expect(chgRes.status).toBe(200);
      const { plan: closedV1 } = (await chgRes.json()) as {
        plan: { status: string; clientDecision: string | null; clientComment: string | null };
      };
      expect(closedV1.status).toBe('changes_requested');
      expect(closedV1.clientDecision).toBe('changes_requested');
      expect(closedV1.clientComment).toBe(fullComment);

      const clientList = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/plans?campaignId=${campaignId}`, {
          headers: headers(client.cookie, false),
        })
      ).json()) as { items: { id: string; status: string }[]; total: number };
      expect(clientList.total).toBe(1);
      expect(clientList.items[0]).toMatchObject({ id: v1.id, status: 'changes_requested' });

      const staffList = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/plans?campaignId=${campaignId}`, {
          headers: headers(staff.cookie, false),
        })
      ).json()) as {
        items: {
          id: string;
          version: number;
          status: string;
          researchSummary: { points: string[] };
        }[];
      };
      expect(staffList.items.map((p) => [p.version, p.status])).toEqual([
        [1, 'changes_requested'],
        [2, 'staff_review'],
      ]);
      const v2 = staffList.items[1];
      expect(v2?.researchSummary.points[1]).toContain(`Revised per feedback: ${fullComment}`);

      // Staff cannot approve closed v1 (409); client cannot see/approve staff_review v2 yet (404).
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: '{}',
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v2?.id}/approve`, {
            method: 'POST',
            headers: headers(client.cookie),
            body: '{}',
          })
        ).status,
      ).toBe(404);

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v2?.id}/approve`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: '{}',
          })
        ).status,
      ).toBe(200);
      const latestClient = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/plan`, {
          headers: headers(client.cookie, false),
        })
      ).json()) as { plan: { id: string; version: number; status: string } | null };
      expect(latestClient.plan).toMatchObject({ id: v2?.id, version: 2, status: 'client_review' });

      const actions = (await database.db.select().from(auditLogs)).map((l) => l.action);
      expect(actions).toContain('plans.changes_requested');
    });
  });

  describe('edge cases', () => {
    it('handles parallel double-generate cleanly (one 201, one 409) and respects poisha bounds', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const client = await signUpUser('Owner');
      const zeroCamp = await seedCampaignWithBrief(client.cookie, staff.cookie, { budget: 0 });
      const maxCamp = await seedCampaignWithBrief(client.cookie, staff.cookie, {
        orgName: 'Max Org',
        budget: PLAN_MAX_AMOUNT_POISHA,
      });

      const [resA, resB] = await Promise.all([
        api.app.request(`/api/v1/organisations/${zeroCamp.orgId}/plans`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ campaignId: zeroCamp.campaignId }),
        }),
        api.app.request(`/api/v1/organisations/${zeroCamp.orgId}/plans`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ campaignId: zeroCamp.campaignId }),
        }),
      ]);
      expect([resA.status, resB.status].sort()).toEqual([201, 409]);

      const maxRes = await api.app.request(`/api/v1/organisations/${maxCamp.orgId}/plans`, {
        method: 'POST',
        headers: headers(staff.cookie),
        body: JSON.stringify({ campaignId: maxCamp.campaignId }),
      });
      expect(maxRes.status).toBe(201);
      const { plan } = (await maxRes.json()) as { plan: { totalPoisha: number } };
      expect(plan.totalPoisha).toBe(PLAN_MAX_AMOUNT_POISHA);
    });

    it('orders planner queue oldest-first and enforces pagination boundaries', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const client = await signUpUser('Owner');
      const c1 = await seedCampaignWithBrief(client.cookie, staff.cookie, {
        orgName: 'Middle Org',
        startedAt: new Date('2026-12-05T10:00:00.000Z'),
      });
      const c2 = await seedCampaignWithBrief(client.cookie, staff.cookie, {
        orgName: 'Oldest Org',
        startedAt: new Date('2026-12-01T10:00:00.000Z'),
      });
      const c3 = await seedCampaignWithBrief(client.cookie, staff.cookie, {
        orgName: 'Newest Org',
        startedAt: new Date('2026-12-10T10:00:00.000Z'),
      });

      const page1 = (await (
        await api.app.request('/api/v1/planner-queue?page=1&limit=2', {
          headers: headers(staff.cookie, false),
        })
      ).json()) as {
        items: { organisation: { name: string }; campaign: { id: string } }[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
      expect(page1.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
      expect(page1.items.map((i) => i.campaign.id)).toEqual([c2.campaignId, c1.campaignId]);

      const page2 = (await (
        await api.app.request('/api/v1/planner-queue?page=2&limit=2', {
          headers: headers(staff.cookie, false),
        })
      ).json()) as typeof page1;
      expect(page2.items.map((i) => i.campaign.id)).toEqual([c3.campaignId]);

      const page3 = (await (
        await api.app.request('/api/v1/planner-queue?page=3&limit=2', {
          headers: headers(staff.cookie, false),
        })
      ).json()) as typeof page1;
      expect(page3.items).toEqual([]);
    });

    it('serializes parallel client approvals and approve vs request-changes races without 500 or duplicate versions', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const client = await signUpUser('Owner');

      const seedReadyPlan = async (orgName: string) => {
        const seeded = await seedCampaignWithBrief(client.cookie, staff.cookie, { orgName });
        const { plan } = (await (
          await api.app.request(`/api/v1/organisations/${seeded.orgId}/plans`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({ campaignId: seeded.campaignId }),
          })
        ).json()) as { plan: { id: string } };
        await api.app.request(`/api/v1/organisations/${seeded.orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: '{}',
        });
        return { ...seeded, planId: plan.id };
      };

      const raceApprove = await seedReadyPlan('Race Approve Org');
      const [app1, app2] = await Promise.all([
        api.app.request(
          `/api/v1/organisations/${raceApprove.orgId}/plans/${raceApprove.planId}/approve`,
          {
            method: 'POST',
            headers: headers(client.cookie),
            body: '{}',
          },
        ),
        api.app.request(
          `/api/v1/organisations/${raceApprove.orgId}/plans/${raceApprove.planId}/approve`,
          {
            method: 'POST',
            headers: headers(client.cookie),
            body: '{}',
          },
        ),
      ]);
      expect([app1.status, app2.status].sort()).toEqual([200, 409]);

      const raceMixed = await seedReadyPlan('Race Mixed Org');
      const [mixApprove, mixChanges] = await Promise.all([
        api.app.request(
          `/api/v1/organisations/${raceMixed.orgId}/plans/${raceMixed.planId}/approve`,
          {
            method: 'POST',
            headers: headers(client.cookie),
            body: '{}',
          },
        ),
        api.app.request(
          `/api/v1/organisations/${raceMixed.orgId}/plans/${raceMixed.planId}/request-changes`,
          {
            method: 'POST',
            headers: headers(client.cookie),
            body: JSON.stringify({ comment: 'Increase stories budget.' }),
          },
        ),
      ]);
      expect([mixApprove.status, mixChanges.status].sort()).toEqual([200, 409]);

      const mixedRows = await database.db
        .select()
        .from(budgetPlans)
        .where(eq(budgetPlans.campaignId, raceMixed.campaignId));
      const versions = mixedRows.map((r) => r.version).sort((a, b) => a - b);
      expect(versions).toEqual(mixApprove.status === 200 ? [1] : [1, 2]);
    });
  });

  describe('error cases', () => {
    it('enforces 409 unapproved/duplicate, 403 client restrictions, and 404 cross-tenant isolation', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const clientA = await signUpUser('Client A');
      const clientB = await signUpUser('Client B');

      const unapproved = await seedCampaignWithBrief(clientA.cookie, staff.cookie, {
        approved: false,
      });
      expect(
        (
          await api.app.request(`/api/v1/organisations/${unapproved.orgId}/plans`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({ campaignId: unapproved.campaignId }),
          })
        ).status,
      ).toBe(409);

      const ready = await seedCampaignWithBrief(clientA.cookie, staff.cookie);
      const firstGen = await api.app.request(`/api/v1/organisations/${ready.orgId}/plans`, {
        method: 'POST',
        headers: headers(staff.cookie),
        body: JSON.stringify({ campaignId: ready.campaignId }),
      });
      expect(firstGen.status).toBe(201);
      const { plan } = (await firstGen.json()) as { plan: { id: string } };

      // Second generate -> 409.
      expect(
        (
          await api.app.request(`/api/v1/organisations/${ready.orgId}/plans`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({ campaignId: ready.campaignId }),
          })
        ).status,
      ).toBe(409);

      // Client cannot generate or read planner queue -> 403.
      expect(
        (
          await api.app.request(`/api/v1/organisations/${ready.orgId}/plans`, {
            method: 'POST',
            headers: headers(clientA.cookie),
            body: JSON.stringify({ campaignId: ready.campaignId }),
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.app.request('/api/v1/planner-queue', {
            headers: headers(clientA.cookie, false),
          })
        ).status,
      ).toBe(403);

      // Cross-tenant read & generate -> 404.
      expect(
        (
          await api.app.request(`/api/v1/organisations/${ready.orgId}/plans`, {
            method: 'POST',
            headers: headers(clientB.cookie),
            body: JSON.stringify({ campaignId: ready.campaignId }),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${ready.orgId}/plans?campaignId=${ready.campaignId}`,
            { headers: headers(clientB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${ready.orgId}/campaigns/${ready.campaignId}/plan`,
            { headers: headers(clientB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${ready.orgId}/plans/${plan.id}`, {
            headers: headers(clientB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${ready.orgId}/plans/${plan.id}/approve`, {
            method: 'POST',
            headers: headers(clientB.cookie),
            body: '{}',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${ready.orgId}/plans/${plan.id}/request-changes`,
            {
              method: 'POST',
              headers: headers(clientB.cookie),
              body: JSON.stringify({ comment: 'Cross tenant' }),
            },
          )
        ).status,
      ).toBe(404);

      // Staff cannot call request-changes (403); client blank comment -> 400.
      await api.app.request(`/api/v1/organisations/${ready.orgId}/plans/${plan.id}/approve`, {
        method: 'POST',
        headers: headers(staff.cookie),
        body: '{}',
      });
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${ready.orgId}/plans/${plan.id}/request-changes`,
            {
              method: 'POST',
              headers: headers(staff.cookie),
              body: JSON.stringify({ comment: 'Staff rejected' }),
            },
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${ready.orgId}/plans/${plan.id}/request-changes`,
            {
              method: 'POST',
              headers: headers(clientA.cookie),
              body: JSON.stringify({ comment: '   ' }),
            },
          )
        ).status,
      ).toBe(400);
    });

    it('rolls back plan status and campaign stage if audit write fails after stage update', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const client = await signUpUser('Owner');
      const { orgId, campaignId } = await seedCampaignWithBrief(client.cookie, staff.cookie);
      const { plan } = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ campaignId }),
        })
      ).json()) as { plan: { id: string } };
      await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
        method: 'POST',
        headers: headers(staff.cookie),
        body: '{}',
      });

      let failSuccessAudit = false;
      const realAudit = container.auditLog;
      const failingAuditLog: AuditLogPort = {
        async append(entry, tx) {
          if (failSuccessAudit && entry.outcome === 'success') {
            throw new Error('simulated plan audit failure');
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
        failSuccessAudit = true;
        expect(
          (
            await failingApi.app.request(
              `/api/v1/organisations/${orgId}/plans/${plan.id}/approve`,
              {
                method: 'POST',
                headers: headers(client.cookie),
                body: '{}',
              },
            )
          ).status,
        ).toBe(500);
        expect(
          (
            await failingApi.app.request(
              `/api/v1/organisations/${orgId}/plans/${plan.id}/request-changes`,
              {
                method: 'POST',
                headers: headers(client.cookie),
                body: JSON.stringify({ comment: 'Should roll back v2' }),
              },
            )
          ).status,
        ).toBe(500);

        const [planRow] = await database.db
          .select()
          .from(budgetPlans)
          .where(eq(budgetPlans.id, plan.id));
        expect(planRow?.status).toBe('client_review');
        expect(planRow?.clientDecision).toBeNull();
        expect(
          await database.db
            .select()
            .from(budgetPlans)
            .where(eq(budgetPlans.campaignId, campaignId)),
        ).toHaveLength(1);
        const [campRow] = await database.db
          .select()
          .from(campaigns)
          .where(eq(campaigns.id, campaignId));
        expect(campRow?.stage).toBe('plan');
      } finally {
        await failingContainer.close();
      }
    });
  });
});
