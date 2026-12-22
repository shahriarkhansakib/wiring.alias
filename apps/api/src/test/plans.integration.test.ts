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
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import { openTestDatabase, type TestDatabase } from './database.js';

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
    if (opts.budget !== undefined) {
      await api.app.request(`/api/v1/organisations/${organisation.id}/client-facts`, {
        method: 'PATCH',
        headers: headers(staffCookie),
        body: JSON.stringify({ totalBudget: opts.budget }),
      });
    }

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
    });
  });
});
