import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import { enrolInTwoFactor, openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

type Client = { cookie: string; orgId: string; campaignId: string };
type Queue = {
  items: {
    organisation: { id: string };
    campaign: { id: string };
    brief?: { status: string } | null;
    plan?: { status: string } | null;
    creativeSet?: { status: string } | null;
    queueStatus?: string;
  }[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};
type Inbox = {
  items: { conversation: { id: string } }[];
  pagination: Queue['pagination'];
};

// The five numbers on the staff dashboard, each read through the filter the dashboard uses.
describe('staff work queues PostgreSQL HTTP integration', () => {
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
  let staff: string;

  /** Sends one request and returns its JSON body, after checking the status. */
  async function call<T>(
    cookie: string,
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    body?: unknown,
    expectedStatus = method === 'POST' ? [200, 201] : [200],
  ): Promise<T> {
    const res = await api.app.request(path, {
      method,
      headers: {
        cookie,
        origin: TRUSTED_ORIGIN,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    expect(expectedStatus, `${method} ${path}`).toContain(res.status);
    return (await res.json()) as T;
  }

  async function signUp(name: string): Promise<{ id: string; cookie: string }> {
    const res = await api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
      body: JSON.stringify({
        name,
        email: `queues-${generateId()}@example.com`,
        password: 'StrongPassword123!',
      }),
    });
    expect(res.status).toBe(200);
    const cookie = res.headers
      .getSetCookie()
      .map((header) => header.split(';')[0]?.trim())
      .filter(Boolean)
      .join('; ');
    const { user } = (await res.json()) as { user: { id: string } };
    return { id: user.id, cookie };
  }

  async function signUpStaff(name: string): Promise<string> {
    const { id, cookie } = await signUp(name);
    const role = await container.authz.authorizationRepository.findRoleByKey('platform_admin');
    if (!role) throw new Error('Missing seeded role: platform_admin');
    await container.authz.authorizationRepository.createPlatformRoleAssignment({
      userId: id,
      roleId: role.id,
      roleKey: 'platform_admin',
      grantedByUserId: null,
      grantedReason: 'work queues integration test',
    });
    await enrolInTwoFactor(database, id);
    return cookie;
  }

  async function newClient(name: string): Promise<Client> {
    const { cookie } = await signUp(name);
    const { organisation } = await call<{ organisation: { id: string } }>(
      cookie,
      'POST',
      '/api/v1/organisations',
      { name },
    );
    const { campaign } = await call<{ campaign: { id: string } }>(
      cookie,
      'POST',
      `/api/v1/organisations/${organisation.id}/campaigns`,
      { name: 'Winter launch' },
    );
    return { cookie, orgId: organisation.id, campaignId: campaign.id };
  }

  const orgPath = (client: Client) => `/api/v1/organisations/${client.orgId}`;
  const setsPath = (client: Client) =>
    `${orgPath(client)}/campaigns/${client.campaignId}/creative-sets`;

  async function generateBrief(client: Client): Promise<string> {
    await call(staff, 'PATCH', `${orgPath(client)}/client-facts`, {
      primaryOffer: 'Clay dinner sets',
      primaryObjective: 'More WhatsApp orders',
      location: 'Khulna',
      totalBudget: 3_000_000,
      targetDuration: '14 days',
    });
    const { brief } = await call<{ brief: { id: string } }>(
      staff,
      'POST',
      `${orgPath(client)}/briefs`,
      { campaignId: client.campaignId },
    );
    return brief.id;
  }

  async function approveBrief(client: Client): Promise<void> {
    const path = `${orgPath(client)}/briefs/${await generateBrief(client)}/approve`;
    await call(staff, 'POST', path, {});
    await call(client.cookie, 'POST', path, {});
  }

  async function generatePlan(client: Client): Promise<string> {
    const { plan } = await call<{ plan: { id: string } }>(
      staff,
      'POST',
      `${orgPath(client)}/plans`,
      { campaignId: client.campaignId },
    );
    return `${orgPath(client)}/plans/${plan.id}`;
  }

  async function approvePlan(client: Client): Promise<void> {
    const path = `${await generatePlan(client)}/approve`;
    await call(staff, 'POST', path, {});
    await call(client.cookie, 'POST', path, {});
  }

  async function generateCreatives(client: Client): Promise<string> {
    const { creativeSet } = await call<{ creativeSet: { id: string } }>(
      staff,
      'POST',
      `${setsPath(client)}/generate`,
    );
    return creativeSet.id;
  }

  async function approveCreatives(client: Client): Promise<string> {
    const setId = await generateCreatives(client);
    await call(staff, 'POST', `${setsPath(client)}/${setId}/approve`);
    await call(client.cookie, 'POST', `${setsPath(client)}/${setId}/approve`);
    return setId;
  }

  async function connectMeta(client: Client): Promise<void> {
    await call(client.cookie, 'POST', `${orgPath(client)}/meta-connection/connect`, {
      adAccountName: 'Queue Ads',
      adAccountId: 'act_queue1',
      pageName: 'Queue Page',
    });
  }

  const briefQueue = (query = '') =>
    call<Queue>(staff, 'GET', `/api/v1/brief-queue?limit=20${query}`);
  const planQueue = (query = '&waitingForStaff=true') =>
    call<Queue>(staff, 'GET', `/api/v1/planner-queue?limit=20${query}`);
  const creativeQueue = (query = '&waitingForStaff=true') =>
    call<Queue>(staff, 'GET', `/api/v1/creative-queue?limit=20${query}`);
  const publishingQueue = (query = '&readyToPublish=true') =>
    call<Queue>(staff, 'GET', `/api/v1/publishing-queue?limit=20${query}`);
  const chatQueue = (cookie = staff) =>
    call<Inbox>(cookie, 'GET', '/api/v1/conversations?limit=20&waitingForStaff=true');
  const campaignIds = (queue: Queue) => queue.items.map((item) => item.campaign.id);

  beforeAll(async () => {
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
    api = createApiApp(container);
  });

  beforeEach(async () => {
    await resetLocalDatabase(env.databaseUrl);
    staff = await signUpStaff('Nusrat Jahan');
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('puts one campaign at each step in the matching queue only', async () => {
      const needsBrief = await newClient('Needs Brief');
      const needsPlan = await newClient('Needs Plan');
      await approveBrief(needsPlan);
      const needsCreatives = await newClient('Needs Creatives');
      await approveBrief(needsCreatives);
      await approvePlan(needsCreatives);
      const ready = await newClient('Ready');
      await approveBrief(ready);
      await approvePlan(ready);
      await approveCreatives(ready);
      await connectMeta(ready);

      const [brief, plan, creative, publishing] = await Promise.all([
        briefQueue(),
        planQueue(),
        creativeQueue(),
        publishingQueue(),
      ]);
      expect(campaignIds(brief)).toEqual([needsBrief.campaignId]);
      expect(brief.items[0]?.brief).toBeNull();
      expect(campaignIds(plan)).toEqual([needsPlan.campaignId]);
      expect(plan.items[0]?.plan).toBeNull();
      expect(campaignIds(creative)).toEqual([needsCreatives.campaignId]);
      expect(creative.items[0]?.creativeSet).toBeNull();
      expect(campaignIds(publishing)).toEqual([ready.campaignId]);
      expect(publishing.items[0]?.queueStatus).toBe('ready_to_publish');
    });

    it('counts a taken-over chat for every staff member until someone replies or hands it back', async () => {
      const secondStaff = await signUpStaff('Tanvir Hasan');
      const client = await newClient('Chat Client');
      const { conversation } = await call<{ conversation: { id: string } }>(
        client.cookie,
        'POST',
        `${orgPath(client)}/conversations`,
        { channel: 'website' },
      );
      const path = `${orgPath(client)}/conversations/${conversation.id}`;
      const totals = async () => [
        (await chatQueue()).pagination.total,
        (await chatQueue(secondStaff)).pagination.total,
      ];

      await call(client.cookie, 'POST', `${path}/messages`, { text: 'Hello' });
      // The AI answers, so nobody waits for staff. Taking over adds only a system notice.
      expect(await totals()).toEqual([0, 0]);
      await call(staff, 'POST', `${path}/take-over`);
      expect(await totals()).toEqual([0, 0]);

      for (const text of ['Is anyone there?', 'I need this today', 'Please reply']) {
        await call(client.cookie, 'POST', `${path}/messages`, { text });
      }
      expect(await totals()).toEqual([1, 1]);

      await call(staff, 'POST', `${path}/read`);
      expect(await totals()).toEqual([1, 1]);

      await call(staff, 'POST', `${path}/messages`, { text: 'Yes, I am here.', author: 'staff' });
      expect(await totals()).toEqual([0, 0]);

      await call(client.cookie, 'POST', `${path}/messages`, { text: 'Thank you' });
      expect(await totals()).toEqual([1, 1]);
      await call(staff, 'POST', `${path}/hand-back`);
      expect(await totals()).toEqual([0, 0]);
    });
  });

  describe('edge cases', () => {
    it('is empty everywhere when nothing waits', async () => {
      const queues = await Promise.all([
        briefQueue(),
        planQueue(),
        creativeQueue(),
        publishingQueue(),
        chatQueue(),
      ]);
      for (const queue of queues) {
        expect(queue).toEqual({
          items: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        });
      }
    });

    it('leaves out a brief, plan or creative set while the client has it, and brings it back on a change request', async () => {
      const client = await newClient('Back and forth');

      const briefPath = `${orgPath(client)}/briefs/${await generateBrief(client)}`;
      expect((await briefQueue()).items[0]?.brief?.status).toBe('staff_review');
      await call(staff, 'POST', `${briefPath}/approve`, {});
      expect((await briefQueue()).pagination.total).toBe(0);
      await call(client.cookie, 'POST', `${briefPath}/request-changes`, { comment: 'Shorter' });
      expect((await briefQueue()).pagination.total).toBe(1);
      const { brief } = await call<{ brief: { id: string } }>(
        staff,
        'GET',
        `${orgPath(client)}/campaigns/${client.campaignId}/brief`,
      );
      await call(staff, 'POST', `${orgPath(client)}/briefs/${brief.id}/approve`, {});
      await call(client.cookie, 'POST', `${orgPath(client)}/briefs/${brief.id}/approve`, {});

      const planPath = await generatePlan(client);
      expect((await planQueue()).items[0]?.plan?.status).toBe('staff_review');
      await call(staff, 'POST', `${planPath}/approve`, {});
      expect((await planQueue()).pagination.total).toBe(0);
      // The Planner page asks without the filter and still lists it.
      expect((await planQueue('')).items[0]?.plan?.status).toBe('client_review');
      await call(client.cookie, 'POST', `${planPath}/request-changes`, { comment: 'More Stories' });
      expect((await planQueue()).pagination.total).toBe(1);
      const { plan } = await call<{ plan: { id: string } }>(
        staff,
        'GET',
        `${orgPath(client)}/campaigns/${client.campaignId}/plan`,
      );
      await call(staff, 'POST', `${orgPath(client)}/plans/${plan.id}/approve`, {});
      await call(client.cookie, 'POST', `${orgPath(client)}/plans/${plan.id}/approve`, {});

      const setPath = `${setsPath(client)}/${await generateCreatives(client)}`;
      expect((await creativeQueue()).items[0]?.creativeSet?.status).toBe('staff_review');
      await call(staff, 'POST', `${setPath}/approve`);
      expect((await creativeQueue()).pagination.total).toBe(0);
      expect((await creativeQueue('')).items[0]?.creativeSet?.status).toBe('client_review');
      await call(client.cookie, 'POST', `${setPath}/request-changes`, { comment: 'Brighter' });
      expect((await creativeQueue()).pagination.total).toBe(1);
    });

    it('counts only campaigns that can be published now, not waiting, live, paused or ended ones', async () => {
      const client = await newClient('Publisher');
      await approveBrief(client);
      await approvePlan(client);
      const creativeSetId = await approveCreatives(client);
      expect((await publishingQueue()).pagination.total).toBe(0); // Meta not connected.
      await connectMeta(client);
      expect((await publishingQueue()).pagination.total).toBe(1);

      const path = `${orgPath(client)}/campaigns/${client.campaignId}`;
      await call(staff, 'POST', `${path}/publish`, { creativeSetId, name: 'Winter launch' });
      expect((await publishingQueue()).pagination.total).toBe(0);
      for (const action of ['pause', 'resume', 'end']) {
        await call(staff, 'POST', `${path}/${action}`);
        expect((await publishingQueue()).pagination.total, action).toBe(0);
      }
      // The Publishing page asks without the filter and still lists it.
      expect((await publishingQueue('')).items[0]?.queueStatus).toBe('ended');
    });

    it('reports the full total on every page', async () => {
      const clients: Client[] = [];
      for (const name of ['First', 'Second', 'Third']) clients.push(await newClient(name));

      const pages = await Promise.all(
        [1, 2].map((page) => call<Queue>(staff, 'GET', `/api/v1/brief-queue?page=${page}&limit=2`)),
      );
      expect(pages.map((page) => page.pagination.total)).toEqual([3, 3]);
      expect(pages.flatMap(campaignIds)).toEqual(clients.map((client) => client.campaignId));
    });
  });

  describe('error cases', () => {
    it('answers clients with 403 and refuses a filter value that is not true or false', async () => {
      const client = await newClient('Curious Client');
      for (const path of [
        '/api/v1/brief-queue',
        '/api/v1/planner-queue?waitingForStaff=true',
        '/api/v1/creative-queue?waitingForStaff=true',
        '/api/v1/publishing-queue?readyToPublish=true',
        '/api/v1/conversations?waitingForStaff=true',
      ]) {
        await call(client.cookie, 'GET', path, undefined, [403]);
      }
      await call(staff, 'GET', '/api/v1/planner-queue?waitingForStaff=maybe', undefined, [400]);
    });
  });
});
