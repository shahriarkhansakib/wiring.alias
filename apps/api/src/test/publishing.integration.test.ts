import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  briefs,
  budgetPlans,
  campaignInsights,
  campaignMetricsSnapshots,
  campaigns,
  clientFacts,
  creativeSetApprovals,
  creativeSets,
  creatives,
  knowledgeFacts,
  metaConnections,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  publishedCampaigns,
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

describe('publishing stage transitions, rules, and audit logs PostgreSQL HTTP integration', () => {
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
    const email = `publishing-${generateId()}@example.com`;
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
        grantedReason: 'publishing integration test',
      });
      await enrolInTwoFactor(database, signedUp.id);
    }
    return { id: signedUp.id, cookie };
  }

  async function createOrgAndCampaign(clientCookie: string, orgName = 'Kanchan Bake House') {
    const orgRes = await api.app.request('/api/v1/organisations', {
      method: 'POST',
      headers: headers(clientCookie),
      body: JSON.stringify({ name: orgName }),
    });
    expect(orgRes.status).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: { id: string } };

    const campRes = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
      method: 'POST',
      headers: headers(clientCookie),
      body: JSON.stringify({ name: 'Eid Launch' }),
    });
    expect(campRes.status).toBe(201);
    const { campaign } = (await campRes.json()) as {
      campaign: { id: string; stage: string };
    };
    return { orgId: organisation.id, campaignId: campaign.id, stage: campaign.stage };
  }

  async function readCampaignStage(cookie: string, orgId: string, campaignId: string) {
    const res = await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}`, {
      headers: headers(cookie, false),
    });
    expect(res.status).toBe(200);
    return ((await res.json()) as { campaign: { stage: string } }).campaign.stage;
  }

  async function approveBrief(
    clientCookie: string,
    staffCookie: string,
    orgId: string,
    campaignId: string,
  ) {
    await api.app.request(`/api/v1/organisations/${orgId}/client-facts`, {
      method: 'PATCH',
      headers: headers(staffCookie),
      body: JSON.stringify({
        primaryOffer: 'Artisan product set',
        primaryObjective: 'Increase inbox orders',
        location: 'Sylhet',
        totalBudget: 3_000_000,
        targetDuration: '14 days',
      }),
    });

    const gen = await api.app.request(`/api/v1/organisations/${orgId}/briefs`, {
      method: 'POST',
      headers: headers(staffCookie),
      body: JSON.stringify({ campaignId }),
    });
    expect(gen.status).toBe(201);
    const { brief } = (await gen.json()) as { brief: { id: string } };
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/briefs/${brief.id}/approve`, {
          method: 'POST',
          headers: headers(staffCookie),
          body: '{}',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/briefs/${brief.id}/approve`, {
          method: 'POST',
          headers: headers(clientCookie),
          body: '{}',
        })
      ).status,
    ).toBe(200);
  }

  async function approvePlan(
    clientCookie: string,
    staffCookie: string,
    orgId: string,
    campaignId: string,
  ) {
    const gen = await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
      method: 'POST',
      headers: headers(staffCookie),
      body: JSON.stringify({ campaignId }),
    });
    expect(gen.status).toBe(201);
    const { plan } = (await gen.json()) as { plan: { id: string; totalPoisha: number } };
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: headers(staffCookie),
          body: JSON.stringify({ internalOnly: true }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: headers(staffCookie),
          body: '{}',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: headers(clientCookie),
          body: '{}',
        })
      ).status,
    ).toBe(200);
    return plan;
  }

  async function approveCreatives(
    clientCookie: string,
    staffCookie: string,
    orgId: string,
    campaignId: string,
  ) {
    const gen = await api.app.request(
      `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/generate`,
      { method: 'POST', headers: headers(staffCookie, false) },
    );
    expect(gen.status).toBe(201);
    const { creativeSet } = (await gen.json()) as { creativeSet: { id: string } };
    expect(
      (
        await api.app.request(
          `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${creativeSet.id}/approve`,
          { method: 'POST', headers: headers(staffCookie, false) },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(
          `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${creativeSet.id}/approve`,
          { method: 'POST', headers: headers(clientCookie, false) },
        )
      ).status,
    ).toBe(200);
    return creativeSet;
  }

  const RESULTS = {
    periodFrom: '2026-04-01T00:00:00.000Z',
    periodTo: '2026-04-14T00:00:00.000Z',
    spendPoisha: 5_000_000,
    impressions: 10_000,
    clicks: 250,
    messages: 40,
  };
  type ResultsRow = typeof RESULTS & { id: string; updatedAt: string };

  /** A published campaign, ready for results. */
  async function publishedCampaign(clientCookie: string, staffCookie: string, orgName?: string) {
    const { orgId, campaignId } = await createOrgAndCampaign(clientCookie, orgName);
    await approveBrief(clientCookie, staffCookie, orgId, campaignId);
    await approvePlan(clientCookie, staffCookie, orgId, campaignId);
    const creativeSet = await approveCreatives(clientCookie, staffCookie, orgId, campaignId);
    const connect = await api.app.request(
      `/api/v1/organisations/${orgId}/meta-connection/connect`,
      {
        method: 'POST',
        headers: headers(clientCookie),
        body: JSON.stringify({
          adAccountName: 'Results Ads',
          adAccountId: 'act_results1',
          pageName: 'Results Page',
        }),
      },
    );
    expect(connect.status).toBe(200);
    const path = `/api/v1/organisations/${orgId}/campaigns/${campaignId}`;
    const publish = await api.app.request(`${path}/publish`, {
      method: 'POST',
      headers: headers(staffCookie),
      body: JSON.stringify({ creativeSetId: creativeSet.id, name: 'Results Launch' }),
    });
    expect(publish.status).toBe(201);
    return { orgId, campaignId, path };
  }

  async function send(
    cookie: string,
    method: 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown,
  ) {
    return api.app.request(path, {
      method,
      headers: headers(cookie, body !== undefined),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  async function recordResults(cookie: string, path: string, overrides = {}): Promise<ResultsRow> {
    const res = await send(cookie, 'POST', `${path}/results`, { ...RESULTS, ...overrides });
    expect(res.status).toBe(201);
    return (await res.json()) as ResultsRow;
  }

  async function readItems<T>(cookie: string, path: string): Promise<T[]> {
    const res = await api.app.request(path, { headers: headers(cookie, false) });
    expect(res.status).toBe(200);
    return ((await res.json()) as { items: T[] }).items;
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
    api = createApiApp(container);
  });

  beforeEach(async () => {
    await database.db.delete(auditLogs);
    await database.db.delete(campaignInsights);
    await database.db.delete(campaignMetricsSnapshots);
    await database.db.delete(publishedCampaigns);
    await database.db.delete(metaConnections);
    await database.db.delete(creativeSetApprovals);
    await database.db.delete(creatives);
    await database.db.delete(creativeSets);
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
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('advances brief -> plan -> creatives -> publishing -> live -> results, uses approved plan budget, allows results after Meta disconnect, and writes audit logs', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { orgId, campaignId, stage } = await createOrgAndCampaign(owner.cookie);
      expect(stage).toBe('brief');

      await approveBrief(owner.cookie, staff.cookie, orgId, campaignId);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('plan');

      const plan = await approvePlan(owner.cookie, staff.cookie, orgId, campaignId);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('creatives');

      const creativeSet = await approveCreatives(owner.cookie, staff.cookie, orgId, campaignId);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('publishing');

      const connectRes = await api.app.request(
        `/api/v1/organisations/${orgId}/meta-connection/connect`,
        {
          method: 'POST',
          headers: headers(owner.cookie),
          body: JSON.stringify({
            adAccountName: 'Kanchan Ads',
            adAccountId: 'act_1001',
            pageName: 'Kanchan Bake House',
          }),
        },
      );
      expect(connectRes.status).toBe(200);

      // Even if a caller passes a bogus budgetPoisha in JSON, server uses approved plan totalPoisha.
      const publishRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`,
        {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({
            creativeSetId: creativeSet.id,
            name: 'Eid Launch Live',
            budgetPoisha: 1,
          }),
        },
      );
      expect(publishRes.status).toBe(201);
      const published = (await publishRes.json()) as { budgetPoisha: number; status: string };
      expect(published.status).toBe('live');
      expect(published.budgetPoisha).toBe(plan.totalPoisha);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('live');

      // First results advance stage live -> results.
      const firstResultsRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/results`,
        {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({
            periodFrom: '2026-04-01T00:00:00.000Z',
            periodTo: '2026-04-14T00:00:00.000Z',
            spendPoisha: 500000,
            impressions: 10000,
            clicks: 250,
            messages: 40,
          }),
        },
      );
      expect(firstResultsRes.status).toBe(201);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('results');

      // Meta disconnect after publishing leaves campaign live and still allows recording subsequent results.
      const disconnectRes = await api.app.request(
        `/api/v1/organisations/${orgId}/meta-connection/disconnect`,
        { method: 'POST', headers: headers(owner.cookie, false) },
      );
      expect(disconnectRes.status).toBe(200);

      const secondResultsRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/results`,
        {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({
            periodFrom: '2026-04-15T00:00:00.000Z',
            periodTo: '2026-04-28T00:00:00.000Z',
            spendPoisha: 250000,
            impressions: 5000,
            clicks: 120,
            messages: 18,
          }),
        },
      );
      expect(secondResultsRes.status).toBe(201);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('results');

      const logs = await database.db.select().from(auditLogs);
      const actions = logs.map((row) => row.action);
      expect(actions).toContain('publishing.meta_connected');
      expect(actions).toContain('publishing.campaign_published');
      expect(actions).toContain('publishing.results_recorded');
      expect(actions).toContain('publishing.meta_disconnected');
    });

    it('shows the corrected numbers and summary to staff and client, and logs the old and new ones', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { path } = await publishedCampaign(owner.cookie, staff.cookie);
      // One zero too many in the impressions, and a wrong spend.
      const saved = await recordResults(staff.cookie, path, { impressions: 100_000 });

      const corrected = { ...RESULTS, spendPoisha: 500_000 };
      const res = await send(staff.cookie, 'PUT', `${path}/results/${saved.id}`, {
        ...corrected,
        expectedUpdatedAt: saved.updatedAt,
      });
      expect(res.status).toBe(200);

      for (const { cookie } of [staff, owner]) {
        const metrics = await readItems<ResultsRow>(cookie, `${path}/metrics`);
        expect(metrics).toHaveLength(1);
        expect(metrics[0]).toMatchObject({ id: saved.id, ...corrected, ctr: 2.5 });
        const insights = await readItems<{ summary: string }>(cookie, `${path}/insights`);
        expect(insights.map((item) => item.summary)).toEqual([
          'Campaign reached 10000 impressions with 250 clicks (2.5% CTR) and 40 message conversations.',
        ]);
      }
      const [staffInsight] = await readItems<object>(staff.cookie, `${path}/insights`);
      expect(staffInsight).toMatchObject({ findings: [], recommendations: [] });
      const [clientInsight] = await readItems<object>(owner.cookie, `${path}/insights`);
      expect(clientInsight).not.toHaveProperty('findings');
      expect(clientInsight).not.toHaveProperty('recommendations');

      const [log] = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, 'publishing.results_updated'));
      expect(log).toMatchObject({ actorUserId: staff.id, targetId: saved.id });
      expect(log?.metadata).toMatchObject({
        before: { spendPoisha: 5_000_000, impressions: 100_000 },
        after: { spendPoisha: 500_000, impressions: 10_000 },
      });
    });

    it('deletes the last period and leaves the campaign published with no results', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { path } = await publishedCampaign(owner.cookie, staff.cookie);
      const saved = await recordResults(staff.cookie, path);

      const res = await send(staff.cookie, 'DELETE', `${path}/results/${saved.id}`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ deleted: true });

      expect(await readItems(owner.cookie, `${path}/metrics`)).toEqual([]);
      expect(await readItems(owner.cookie, `${path}/insights`)).toEqual([]);
      const published = await api.app.request(`${path}/published`, {
        headers: headers(owner.cookie, false),
      });
      expect(((await published.json()) as { status: string }).status).toBe('live');
      const [log] = await database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, 'publishing.results_deleted'));
      expect(log?.metadata).toMatchObject({ before: { spendPoisha: 5_000_000, clicks: 250 } });

      // The same period can be recorded again.
      await recordResults(staff.cookie, path);
    });
  });

  describe('edge cases', () => {
    it('corrects results of a paused and of an ended campaign', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { path } = await publishedCampaign(owner.cookie, staff.cookie);
      let current = await recordResults(staff.cookie, path);
      for (const [action, messages] of [
        ['pause', 41],
        ['end', 42],
      ] as const) {
        expect((await send(staff.cookie, 'POST', `${path}/${action}`)).status).toBe(200);
        const res = await send(staff.cookie, 'PUT', `${path}/results/${current.id}`, {
          ...RESULTS,
          messages,
          expectedUpdatedAt: current.updatedAt,
        });
        expect(res.status, action).toBe(200);
        current = (await res.json()) as ResultsRow;
        expect(current.messages).toBe(messages);
      }
    });

    it('accepts periods that touch, and never shows the texts of old insight rows', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { orgId, campaignId, path } = await publishedCampaign(owner.cookie, staff.cookie);
      await database.db.insert(campaignInsights).values({
        id: generateId(),
        organisationId: orgId,
        campaignId,
        summary: 'Old text with a wrong number: 999999',
        findings: ['Old finding'],
        recommendations: ['Test a fresh headline variant in the next campaign run.'],
      });
      await recordResults(staff.cookie, path);
      await recordResults(staff.cookie, path, {
        periodFrom: '2026-04-15T00:00:00.000Z',
        periodTo: '2026-04-28T00:00:00.000Z',
      });
      const insights = await readItems<object>(staff.cookie, `${path}/insights`);
      expect(insights).toHaveLength(2);
      expect(JSON.stringify(insights)).not.toMatch(/999999|Old finding|headline variant/);
    });

    it('lets only one of two staff members win when they edit the same period at once', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const colleague = await signUpUser('Colleague', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { path } = await publishedCampaign(owner.cookie, staff.cookie);
      const saved = await recordResults(staff.cookie, path);

      const edit = (cookie: string, messages: number) =>
        send(cookie, 'PUT', `${path}/results/${saved.id}`, {
          ...RESULTS,
          messages,
          expectedUpdatedAt: saved.updatedAt,
        });
      const answers = await Promise.all([edit(staff.cookie, 50), edit(colleague.cookie, 60)]);
      expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
      const refused = answers.find((res) => res.status === 409);
      const body = (await refused?.json()) as { error: { details: { code: string }[] } };
      expect(body.error.details[0]?.code).toBe('RESULTS_CHANGED_BY_OTHERS');
    });

    it('records only one of two overlapping periods that are saved at once', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { path } = await publishedCampaign(owner.cookie, staff.cookie);
      const answers = await Promise.all(
        ['2026-04-14T00:00:00.000Z', '2026-04-20T00:00:00.000Z'].map((periodTo) =>
          send(staff.cookie, 'POST', `${path}/results`, { ...RESULTS, periodTo }),
        ),
      );
      expect(answers.map((res) => res.status).sort()).toEqual([201, 409]);
      expect(await readItems(staff.cookie, `${path}/metrics`)).toHaveLength(1);
    });

    it('recovers legacy creatives-stage campaign with approved creative set without migration and handles concurrent publish cleanly', async () => {
      const staff = await signUpUser('Staff Recovery', 'platform_admin');
      const owner = await signUpUser('Owner Recovery');
      const { orgId, campaignId } = await createOrgAndCampaign(owner.cookie, 'Legacy Bakery');

      await approveBrief(owner.cookie, staff.cookie, orgId, campaignId);
      const plan = await approvePlan(owner.cookie, staff.cookie, orgId, campaignId);
      const creativeSet = await approveCreatives(owner.cookie, staff.cookie, orgId, campaignId);

      // Simulate pre-#181 DB row: creative_sets.status = 'approved' while campaigns.stage = 'creatives'.
      await database.db
        .update(campaigns)
        .set({ stage: 'creatives' })
        .where(eq(campaigns.id, campaignId));

      await api.app.request(`/api/v1/organisations/${orgId}/meta-connection/connect`, {
        method: 'POST',
        headers: headers(owner.cookie),
        body: JSON.stringify({
          adAccountName: 'Legacy Ads',
          adAccountId: 'act_2001',
          pageName: 'Legacy Page',
        }),
      });

      const [resA, resB] = await Promise.all([
        api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ creativeSetId: creativeSet.id, name: 'Concurrent A' }),
        }),
        api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`, {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ creativeSetId: creativeSet.id, name: 'Concurrent B' }),
        }),
      ]);
      const statuses = [resA.status, resB.status].sort();
      expect(statuses).toEqual([201, 409]);

      const winner = resA.status === 201 ? resA : resB;
      const payload = (await winner.json()) as { budgetPoisha: number; status: string };
      expect(payload.status).toBe('live');
      expect(payload.budgetPoisha).toBe(plan.totalPoisha);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('live');
    });
  });

  describe('error cases', () => {
    it('refuses clients with 403, other organisations and unknown periods with 404', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const member = await signUpUser('Member');
      const otherOwner = await signUpUser('Other Owner');
      const { orgId, path } = await publishedCampaign(owner.cookie, staff.cookie);
      const other = await publishedCampaign(otherOwner.cookie, staff.cookie, 'Other Org');
      await database.db.insert(organisationMembers).values({
        id: generateId(),
        organisationId: orgId,
        userId: member.id,
        role: 'member',
      });
      const saved = await recordResults(staff.cookie, path);
      const update = { ...RESULTS, messages: 1, expectedUpdatedAt: saved.updatedAt };

      for (const [cookie, target, status] of [
        [owner.cookie, `${path}/results/${saved.id}`, 403],
        [member.cookie, `${path}/results/${saved.id}`, 403],
        [otherOwner.cookie, `${path}/results/${saved.id}`, 404],
        // Staff may open both organisations, but the period belongs to the first one.
        [staff.cookie, `${other.path}/results/${saved.id}`, 404],
        [staff.cookie, `${path}/results/${generateId()}`, 404],
      ] as const) {
        expect((await send(cookie, 'PUT', target, update)).status).toBe(status);
        expect((await send(cookie, 'DELETE', target)).status).toBe(status);
      }
      expect(await readItems(owner.cookie, `${path}/metrics`)).toMatchObject([RESULTS]);
    });

    it('refuses dates that overlap another period, and numbers that cannot be right', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const { path } = await publishedCampaign(owner.cookie, staff.cookie);
      await recordResults(staff.cookie, path);
      const second = await recordResults(staff.cookie, path, {
        periodFrom: '2026-04-15T00:00:00.000Z',
        periodTo: '2026-04-28T00:00:00.000Z',
      });

      const target = `${path}/results/${second.id}`;
      const res = await send(staff.cookie, 'PUT', target, {
        ...RESULTS,
        periodFrom: '2026-04-14T00:00:00.000Z',
        periodTo: '2026-04-28T00:00:00.000Z',
        expectedUpdatedAt: second.updatedAt,
      });
      expect(res.status).toBe(409);
      const body = (await res.json()) as {
        error: { message: string; details: { code: string }[] };
      };
      expect(body.error.message).toBe(
        'These dates overlap the results already recorded for 2026-04-01 to 2026-04-14.',
      );
      expect(body.error.details[0]?.code).toBe('RESULTS_PERIOD_OVERLAPS');

      for (const wrong of [
        { clicks: 10_001 },
        { spendPoisha: -1 },
        { impressions: 2_147_483_648 },
        { periodFrom: '2026-05-01T00:00:00.000Z' },
      ]) {
        const answer = await send(staff.cookie, 'PUT', target, {
          ...RESULTS,
          expectedUpdatedAt: second.updatedAt,
          ...wrong,
        });
        expect(answer.status, JSON.stringify(wrong)).toBe(400);
      }
    });

    it('answers staff the same way on platform and organisation routes when a platform setting is not met', async () => {
      const staff = await signUpUser('Staff Settings', 'platform_admin');
      const owner = await signUpUser('Owner Settings');
      const { orgId } = await createOrgAndCampaign(owner.cookie, 'Settings Org');
      const paths = [
        '/api/v1/platform/status',
        '/api/v1/organisations',
        `/api/v1/organisations/${orgId}`,
        `/api/v1/organisations/${orgId}/campaigns`,
        '/api/v1/conversations',
        '/api/v1/planner-queue',
        '/api/v1/publishing-queue',
      ];
      const get = (path: string, cookie: string) =>
        api.app.request(path, { headers: headers(cookie, false) });

      for (const path of paths) expect((await get(path, staff.cookie)).status, path).toBe(200);

      await database.db.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, staff.id));
      for (const path of paths) {
        const res = await get(path, staff.cookie);
        expect(res.status, path).toBe(403);
        expect(await res.json(), path).toMatchObject({ error: { code: 'PLATFORM_MFA_REQUIRED' } });
      }
      // The setting is about staff: the client, who has no 2FA either, is not affected.
      expect((await get(`/api/v1/organisations/${orgId}`, owner.cookie)).status).toBe(200);
    });

    it('enforces 409 gates for missing Meta, unapproved creatives, unapproved plan, results before publish, and duplicate period', async () => {
      const staff = await signUpUser('Staff Errors', 'platform_admin');
      const owner = await signUpUser('Owner Errors');
      const { orgId, campaignId } = await createOrgAndCampaign(owner.cookie, 'Error Bakery');

      // Results before publishing -> 409
      const earlyResults = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/results`,
        {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({
            periodFrom: '2026-04-01T00:00:00.000Z',
            periodTo: '2026-04-14T00:00:00.000Z',
            spendPoisha: 1000,
            impressions: 100,
            clicks: 5,
            messages: 1,
          }),
        },
      );
      expect(earlyResults.status).toBe(409);

      // Publish before creatives/Meta/plan -> 409
      await approveBrief(owner.cookie, staff.cookie, orgId, campaignId);
      await approvePlan(owner.cookie, staff.cookie, orgId, campaignId);

      // Create creative set in staff_review (unapproved)
      const genSetRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/generate`,
        { method: 'POST', headers: headers(staff.cookie, false) },
      );
      expect(genSetRes.status).toBe(201);
      const { creativeSet: draftSet } = (await genSetRes.json()) as {
        creativeSet: { id: string };
      };

      // Without Meta -> 409
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({ creativeSetId: draftSet.id, name: 'No Meta' }),
          })
        ).status,
      ).toBe(409);

      // Connect Meta, still unapproved creatives -> 409
      await api.app.request(`/api/v1/organisations/${orgId}/meta-connection/connect`, {
        method: 'POST',
        headers: headers(owner.cookie),
        body: JSON.stringify({
          adAccountName: 'Err Ads',
          adAccountId: 'act_3001',
          pageName: 'Err Page',
        }),
      });
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({ creativeSetId: draftSet.id, name: 'Unapproved Set' }),
          })
        ).status,
      ).toBe(409);

      // Client approves creatives, duplicate period after publish -> 409
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${draftSet.id}/approve`,
            { method: 'POST', headers: headers(staff.cookie, false) },
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${draftSet.id}/approve`,
            { method: 'POST', headers: headers(owner.cookie, false) },
          )
        ).status,
      ).toBe(200);

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({ creativeSetId: draftSet.id, name: 'Now Valid' }),
          })
        ).status,
      ).toBe(201);

      const periodBody = JSON.stringify({
        periodFrom: '2026-04-01T00:00:00.000Z',
        periodTo: '2026-04-14T00:00:00.000Z',
        spendPoisha: 1000,
        impressions: 100,
        clicks: 5,
        messages: 1,
      });
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/results`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: periodBody,
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/results`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: periodBody,
          })
        ).status,
      ).toBe(409);
    });

    it('supports pause/resume/end lifecycle transitions, stage=results pause/resume, concurrent pause, audit logs, and paginated staff publishing queue', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const owner = await signUpUser('Owner');
      const member = await signUpUser('Member');
      const otherOwner = await signUpUser('Other Owner');

      const { orgId, campaignId } = await createOrgAndCampaign(owner.cookie, 'Lifecycle Org');
      await database.db.insert(organisationMembers).values({
        id: generateId(),
        organisationId: orgId,
        userId: member.id,
        role: 'member',
      });

      // Second org: ready without Meta connected -> waiting_for_meta in queue
      const secondOrg = await createOrgAndCampaign(otherOwner.cookie, 'Waiting Meta Org');
      await approveBrief(otherOwner.cookie, staff.cookie, secondOrg.orgId, secondOrg.campaignId);
      await approvePlan(otherOwner.cookie, staff.cookie, secondOrg.orgId, secondOrg.campaignId);
      await approveCreatives(
        otherOwner.cookie,
        staff.cookie,
        secondOrg.orgId,
        secondOrg.campaignId,
      );

      // Third org: legacy 'creatives' stage with approved creative set (no plan yet -> blocked)
      const thirdOrg = await createOrgAndCampaign(otherOwner.cookie, 'Legacy Creatives Org');
      await approveBrief(otherOwner.cookie, staff.cookie, thirdOrg.orgId, thirdOrg.campaignId);
      await approvePlan(otherOwner.cookie, staff.cookie, thirdOrg.orgId, thirdOrg.campaignId);
      const legacySet = await approveCreatives(
        otherOwner.cookie,
        staff.cookie,
        thirdOrg.orgId,
        thirdOrg.campaignId,
      );
      await database.db
        .update(campaigns)
        .set({ stage: 'creatives' })
        .where(eq(campaigns.id, thirdOrg.campaignId));

      // Unpublished campaign lifecycle -> 404
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`, {
            method: 'POST',
            headers: headers(owner.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Prepare orgId campaign for publish
      await approveBrief(owner.cookie, staff.cookie, orgId, campaignId);
      await approvePlan(owner.cookie, staff.cookie, orgId, campaignId);
      const creativeSet = await approveCreatives(owner.cookie, staff.cookie, orgId, campaignId);
      await api.app.request(`/api/v1/organisations/${orgId}/meta-connection/connect`, {
        method: 'POST',
        headers: headers(owner.cookie),
        body: JSON.stringify({
          adAccountName: 'Lifecycle Ads',
          adAccountId: 'act_lc1',
          pageName: 'Lifecycle Page',
        }),
      });

      // Queue before publishing: orgId is ready_to_publish, secondOrg is waiting_for_meta, thirdOrg is ready_to_publish (legacy creatives)
      const nonStaffQueueRes = await api.app.request('/api/v1/publishing-queue', {
        headers: headers(owner.cookie, false),
      });
      expect(nonStaffQueueRes.status).toBe(403);

      const queuePage1 = await api.app.request('/api/v1/publishing-queue?page=1&limit=2', {
        headers: headers(staff.cookie, false),
      });
      expect(queuePage1.status).toBe(200);
      const q1Json = (await queuePage1.json()) as {
        items: Array<{
          campaign: { id: string };
          queueStatus: string;
          missing: string[];
        }>;
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      };
      expect(q1Json.pagination.page).toBe(1);
      expect(q1Json.pagination.limit).toBe(2);
      expect(q1Json.pagination.total).toBe(3);
      expect(q1Json.pagination.totalPages).toBe(2);
      expect(q1Json.items).toHaveLength(2);

      const queueAll = await api.app.request('/api/v1/publishing-queue?page=1&limit=20', {
        headers: headers(staff.cookie, false),
      });
      expect(queueAll.status).toBe(200);
      const allJson = (await queueAll.json()) as {
        items: Array<{
          campaign: { id: string; stage: string };
          creativeSet: { id: string } | null;
          queueStatus: string;
          missing: string[];
        }>;
      };
      const byCamp = new Map(allJson.items.map((item) => [item.campaign.id, item]));
      expect(byCamp.get(campaignId)?.queueStatus).toBe('ready_to_publish');
      expect(byCamp.get(campaignId)?.missing).toEqual([]);
      expect(byCamp.get(secondOrg.campaignId)?.queueStatus).toBe('waiting_for_meta');
      expect(byCamp.get(secondOrg.campaignId)?.missing).toEqual(['meta_not_connected']);
      expect(byCamp.get(thirdOrg.campaignId)?.campaign.stage).toBe('creatives');
      expect(byCamp.get(thirdOrg.campaignId)?.creativeSet?.id).toBe(legacySet.id);
      expect(byCamp.get(thirdOrg.campaignId)?.queueStatus).toBe('waiting_for_meta');

      // Publish orgId campaign -> live
      const pubRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/publish`,
        {
          method: 'POST',
          headers: headers(staff.cookie),
          body: JSON.stringify({ creativeSetId: creativeSet.id, name: 'Lifecycle Launch' }),
        },
      );
      expect(pubRes.status).toBe(201);

      // Member cannot pause, resume, or end (403); Owner cannot end (403); Cross-tenant gets 404
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`, {
            method: 'POST',
            headers: headers(member.cookie, false),
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/end`, {
            method: 'POST',
            headers: headers(owner.cookie, false),
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`, {
            method: 'POST',
            headers: headers(otherOwner.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Concurrent pause: one 200, one 409
      const [p1, p2] = await Promise.all([
        api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`, {
          method: 'POST',
          headers: headers(owner.cookie, false),
        }),
        api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`, {
          method: 'POST',
          headers: headers(staff.cookie, false),
        }),
      ]);
      expect([p1.status, p2.status].sort((a, b) => a - b)).toEqual([200, 409]);

      // Already paused -> 409
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`, {
            method: 'POST',
            headers: headers(owner.cookie, false),
          })
        ).status,
      ).toBe(409);

      // Owner resumes -> 200, resume again -> 409
      const resumed = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/resume`,
        { method: 'POST', headers: headers(owner.cookie, false) },
      );
      expect(resumed.status).toBe(200);
      expect(((await resumed.json()) as { status: string }).status).toBe('live');

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/resume`, {
            method: 'POST',
            headers: headers(staff.cookie, false),
          })
        ).status,
      ).toBe(409);

      // Record results -> stage advances to 'results'; pause & resume still work and keep stage='results'
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/results`, {
            method: 'POST',
            headers: headers(staff.cookie),
            body: JSON.stringify({
              periodFrom: '2026-04-01T00:00:00.000Z',
              periodTo: '2026-04-14T00:00:00.000Z',
              spendPoisha: 1000,
              impressions: 100,
              clicks: 5,
              messages: 1,
            }),
          })
        ).status,
      ).toBe(201);
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('results');

      const pausedAtResults = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/pause`,
        { method: 'POST', headers: headers(owner.cookie, false) },
      );
      expect(pausedAtResults.status).toBe(200);
      expect(((await pausedAtResults.json()) as { status: string }).status).toBe('paused');
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('results');

      const resumedAtResults = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/resume`,
        { method: 'POST', headers: headers(staff.cookie, false) },
      );
      expect(resumedAtResults.status).toBe(200);
      expect(((await resumedAtResults.json()) as { status: string }).status).toBe('live');
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('results');

      // Staff ends campaign -> ended; further pause/resume/end -> 409
      const endedRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/end`,
        { method: 'POST', headers: headers(staff.cookie, false) },
      );
      expect(endedRes.status).toBe(200);
      expect(((await endedRes.json()) as { status: string }).status).toBe('ended');
      expect(await readCampaignStage(owner.cookie, orgId, campaignId)).toBe('results');

      for (const op of ['pause', 'resume', 'end']) {
        expect(
          (
            await api.app.request(`/api/v1/organisations/${orgId}/campaigns/${campaignId}/${op}`, {
              method: 'POST',
              headers: headers(staff.cookie, false),
            })
          ).status,
        ).toBe(409);
      }

      // Queue reflects ended status and orders unpublished items first
      const queueAfter = await api.app.request('/api/v1/publishing-queue?page=1&limit=20', {
        headers: headers(staff.cookie, false),
      });
      expect(queueAfter.status).toBe(200);
      const afterJson = (await queueAfter.json()) as {
        items: Array<{ campaign: { id: string }; queueStatus: string }>;
      };
      expect(afterJson.items.at(-1)?.campaign.id).toBe(campaignId);
      expect(afterJson.items.at(-1)?.queueStatus).toBe('ended');

      // Audit logs contain pause, resume, end, and rejected entries
      const logs = await database.db.select().from(auditLogs);
      const actions = logs.map((l) => l.action);
      expect(actions).toContain('publishing.campaign_paused');
      expect(actions).toContain('publishing.campaign_resumed');
      expect(actions).toContain('publishing.campaign_ended');
      expect(actions).toContain('publishing.pause.rejected');
      expect(actions).toContain('publishing.end.rejected');
    });
  });
});
