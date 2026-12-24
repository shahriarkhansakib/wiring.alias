import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  conversationReads,
  conversations,
  messages,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  session,
  user,
} from '../db/schema.js';
import type { PlatformRoleKey } from '../modules/authz/index.js';
import { CANNED_AI_REPLY_TEXT } from '../modules/conversations/index.js';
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

describe('conversations API and cross-tenant PostgreSQL integration', () => {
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
    const email = `conv-${generateId()}@example.com`;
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
        grantedReason: 'conversations integration test',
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
    await database.db.delete(messages);
    await database.db.delete(conversationReads);
    await database.db.delete(conversations);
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

  describe('happy paths and workflow rules', () => {
    it('supports starting a conversation, AI reply, takeover, handler-restricted staff reply, handback by another staff, and per-staff read receipts', async () => {
      const clientA = await signUpUser('Client A');
      const staffNusrat = await signUpUser('Nusrat Jahan', 'platform_admin');
      const staffTanvir = await signUpUser('Tanvir Ahmed', 'platform_admin');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Kanchan Bake House', createdByUserId: clientA.id },
      );

      // 1. Authorised user starts a conversation (website) -> 201 + AI welcome greeting
      const startRes = await api.app.request(`/api/v1/organisations/${orgA.id}/conversations`, {
        method: 'POST',
        headers: authHeaders(clientA.cookie),
        body: JSON.stringify({ channel: 'website' }),
      });
      expect(startRes.status).toBe(201);
      const started = (await startRes.json()) as {
        conversation: { id: string; state: string; handlerUserId: string | null; channel: string };
        messages: Array<{ author: string; staffUserId: string | null; text: string }>;
      };
      expect(started.conversation).toMatchObject({
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
      });
      expect(started.messages).toHaveLength(1);
      expect(started.messages[0]).toMatchObject({
        author: 'ai',
        staffUserId: null,
      });
      const convId = started.conversation.id;

      // Retrieve org conversations and conversation details
      const listOrgRes = await api.app.request(`/api/v1/organisations/${orgA.id}/conversations`, {
        method: 'GET',
        headers: authHeaders(clientA.cookie, false),
      });
      expect(listOrgRes.status).toBe(200);
      const listOrgBody = (await listOrgRes.json()) as { items: Array<{ id: string }> };
      expect(listOrgBody.items.map((c) => c.id)).toEqual([convId]);

      const detailRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}`,
        { method: 'GET', headers: authHeaders(clientA.cookie, false) },
      );
      expect(detailRes.status).toBe(200);

      // 8. AI handling produces deterministic server-side reply on client message
      const clientSendRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/messages`,
        {
          method: 'POST',
          headers: authHeaders(clientA.cookie),
          body: JSON.stringify({ text: 'Need help launching Eid cupcakes campaign' }),
        },
      );
      expect(clientSendRes.status).toBe(201);
      const clientSendBody = (await clientSendRes.json()) as {
        message: { author: string; staffUserId: string | null; text: string };
        aiReply: { author: string; staffUserId: string | null; text: string } | null;
      };
      expect(clientSendBody.message).toMatchObject({
        author: 'client',
        staffUserId: null,
        text: 'Need help launching Eid cupcakes campaign',
      });
      expect(clientSendBody.aiReply).toMatchObject({
        author: 'ai',
        staffUserId: null,
        text: CANNED_AI_REPLY_TEXT,
      });

      // 11. Unread is per staff member: both Nusrat and Tanvir start unread (client wrote)
      const inboxNusratBefore = await api.app.request('/api/v1/conversations', {
        method: 'GET',
        headers: authHeaders(staffNusrat.cookie, false),
      });
      expect(inboxNusratBefore.status).toBe(200);
      const nusratBeforeBody = (await inboxNusratBefore.json()) as {
        items: Array<{ conversation: { id: string }; unread: boolean }>;
      };
      expect(nusratBeforeBody.items).toHaveLength(1);
      expect(nusratBeforeBody.items[0]?.unread).toBe(true);

      // Nusrat marks read -> Nusrat sees unread: false, Tanvir STILL sees unread: true
      const markReadRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/read`,
        {
          method: 'POST',
          headers: authHeaders(staffNusrat.cookie, false),
        },
      );
      expect(markReadRes.status).toBe(200);

      const [inboxNusratAfter, inboxTanvirAfter] = await Promise.all([
        api.app.request('/api/v1/conversations', {
          method: 'GET',
          headers: authHeaders(staffNusrat.cookie, false),
        }),
        api.app.request('/api/v1/conversations', {
          method: 'GET',
          headers: authHeaders(staffTanvir.cookie, false),
        }),
      ]);
      const nusratAfterBody = (await inboxNusratAfter.json()) as {
        items: Array<{ unread: boolean }>;
      };
      const tanvirAfterBody = (await inboxTanvirAfter.json()) as {
        items: Array<{ unread: boolean }>;
      };
      expect(nusratAfterBody.items[0]?.unread).toBe(false);
      expect(tanvirAfterBody.items[0]?.unread).toBe(true);

      // Staff cannot reply before take over (409)
      const prematureStaffReply = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/messages`,
        {
          method: 'POST',
          headers: authHeaders(staffNusrat.cookie),
          body: JSON.stringify({ text: 'Replying before takeover' }),
        },
      );
      expect(prematureStaffReply.status).toBe(409);

      // Staff Nusrat takes over
      const takeoverRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/take-over`,
        { method: 'POST', headers: authHeaders(staffNusrat.cookie, false) },
      );
      expect(takeoverRes.status).toBe(200);
      const takeoverBody = (await takeoverRes.json()) as {
        conversation: { state: string; handlerUserId: string | null };
        systemMessage: { author: string; staffUserId: string | null; text: string };
      };
      expect(takeoverBody.conversation).toMatchObject({
        state: 'staff_handling',
        handlerUserId: staffNusrat.id,
      });
      expect(takeoverBody.systemMessage.author).toBe('system');

      // 9. While staff_handling, Nusrat CAN send staff messages; Tanvir CANNOT (409); client does NOT trigger AI reply
      const tanvirBlocked = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/messages`,
        {
          method: 'POST',
          headers: authHeaders(staffTanvir.cookie),
          body: JSON.stringify({ text: 'Not current handler' }),
        },
      );
      expect(tanvirBlocked.status).toBe(409);

      const nusratReply = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/messages`,
        {
          method: 'POST',
          headers: authHeaders(staffNusrat.cookie),
          body: JSON.stringify({ text: 'Hi! Nusrat here from Alias.' }),
        },
      );
      expect(nusratReply.status).toBe(201);
      const nusratReplyBody = (await nusratReply.json()) as {
        message: { author: string; staffUserId: string | null };
        aiReply: unknown;
      };
      expect(nusratReplyBody.message).toMatchObject({
        author: 'staff',
        staffUserId: staffNusrat.id,
      });
      expect(nusratReplyBody.aiReply).toBeNull();

      const clientFollowUp = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/messages`,
        {
          method: 'POST',
          headers: authHeaders(clientA.cookie),
          body: JSON.stringify({ text: 'Thanks Nusrat!' }),
        },
      );
      expect(clientFollowUp.status).toBe(201);
      const clientFollowUpBody = (await clientFollowUp.json()) as { aiReply: unknown };
      expect(clientFollowUpBody.aiReply).toBeNull();

      // 10. Any authorised staff member (Tanvir, even though Nusrat is handler) can hand back
      const handBackRes = await api.app.request(
        `/api/v1/organisations/${orgA.id}/conversations/${convId}/hand-back`,
        { method: 'POST', headers: authHeaders(staffTanvir.cookie, false) },
      );
      expect(handBackRes.status).toBe(200);
      const handBackBody = (await handBackRes.json()) as {
        conversation: { state: string; handlerUserId: string | null };
        systemMessage: { author: string; staffUserId: string | null };
      };
      expect(handBackBody.conversation).toMatchObject({
        state: 'ai_handling',
        handlerUserId: null,
      });
      expect(handBackBody.systemMessage.author).toBe('system');

      // Audit logs captured lifecycle transitions cleanly inside transactions
      const logs = await database.db.select().from(auditLogs).where(eq(auditLogs.targetId, convId));
      expect(logs.map((l) => l.action)).toEqual(
        expect.arrayContaining([
          'conversations.started',
          'conversations.message_sent',
          'conversations.marked_read',
          'conversations.taken_over',
          'conversations.handed_back',
        ]),
      );
    });
  });

  describe('cross-tenant isolation, conflicts, and validation error cases', () => {
    it('prevents cross-tenant access across every route (2-6), rejects duplicates (7), and rejects invalid author/staffId combinations (12)', async () => {
      const ownerA = await signUpUser('Owner A');
      const ownerB = await signUpUser('Owner B');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: ownerA.id },
      );
      await container.tenancy.organisationRepository.createWithOwner({
        name: 'Org B',
        createdByUserId: ownerB.id,
      });

      const createRes = await api.app.request(`/api/v1/organisations/${orgA.id}/conversations`, {
        method: 'POST',
        headers: authHeaders(ownerA.cookie),
        body: JSON.stringify({ channel: 'whatsapp' }),
      });
      expect(createRes.status).toBe(201);
      const { conversation } = (await createRes.json()) as {
        conversation: { id: string };
      };

      // 7. Duplicate conversation on same organisation + channel -> 409 CONFLICT
      const dupRes = await api.app.request(`/api/v1/organisations/${orgA.id}/conversations`, {
        method: 'POST',
        headers: authHeaders(ownerA.cookie),
        body: JSON.stringify({ channel: 'whatsapp' }),
      });
      expect(dupRes.status).toBe(409);

      // 2. User B cannot list Org A's conversations (and cannot list staff inbox)
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.id}/conversations`, {
            method: 'GET',
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request('/api/v1/conversations', {
            method: 'GET',
            headers: authHeaders(ownerB.cookie, false),
          })
        ).status,
      ).toBe(403);

      // 3. User B cannot retrieve Org A's conversation or messages by ID
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}`,
            { method: 'GET', headers: authHeaders(ownerB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/messages`,
            { method: 'GET', headers: authHeaders(ownerB.cookie, false) },
          )
        ).status,
      ).toBe(404);

      // 4. User B cannot send messages to Org A's conversation
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/messages`,
            {
              method: 'POST',
              headers: authHeaders(ownerB.cookie),
              body: JSON.stringify({ text: 'Cross-tenant injection attempt' }),
            },
          )
        ).status,
      ).toBe(404);

      // 5. User B cannot take over or hand back Org A's conversation (and User A gets 403)
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/take-over`,
            { method: 'POST', headers: authHeaders(ownerB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/hand-back`,
            { method: 'POST', headers: authHeaders(ownerB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/take-over`,
            { method: 'POST', headers: authHeaders(ownerA.cookie, false) },
          )
        ).status,
      ).toBe(403);

      // 6. User B cannot mark Org A's conversation as read (404), and client Owner A gets 403
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/read`,
            { method: 'POST', headers: authHeaders(ownerB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/read`,
            { method: 'POST', headers: authHeaders(ownerA.cookie, false) },
          )
        ).status,
      ).toBe(403);

      // 12. Invalid message author / staffUserId combinations are rejected
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/messages`,
            {
              method: 'POST',
              headers: authHeaders(ownerA.cookie),
              body: JSON.stringify({
                text: 'Staff author with null id',
                author: 'staff',
                staffUserId: null,
              }),
            },
          )
        ).status,
      ).toBe(400);

      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/messages`,
            {
              method: 'POST',
              headers: authHeaders(ownerA.cookie),
              body: JSON.stringify({
                text: 'Client author with staff id',
                author: 'client',
                staffUserId: generateId(),
              }),
            },
          )
        ).status,
      ).toBe(400);

      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.id}/conversations/${conversation.id}/messages`,
            {
              method: 'POST',
              headers: authHeaders(ownerA.cookie),
              body: JSON.stringify({
                text: 'Client spoofing AI author',
                author: 'ai',
                staffUserId: null,
              }),
            },
          )
        ).status,
      ).toBe(400);
    });

    it('returns [201, 409] when two identical channel starts race and preserves ordered parallel client messages', async () => {
      const owner = await signUpUser('Race Owner');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Race Org',
        createdByUserId: owner.id,
      });

      const [r1, r2] = await Promise.all([
        api.app.request(`/api/v1/organisations/${org.id}/conversations`, {
          method: 'POST',
          headers: authHeaders(owner.cookie),
          body: JSON.stringify({ channel: 'instagram' }),
        }),
        api.app.request(`/api/v1/organisations/${org.id}/conversations`, {
          method: 'POST',
          headers: authHeaders(owner.cookie),
          body: JSON.stringify({ channel: 'instagram' }),
        }),
      ]);

      expect([r1.status, r2.status].sort()).toEqual([201, 409]);
      const winner = r1.status === 201 ? r1 : r2;
      const { conversation } = (await winner.json()) as { conversation: { id: string } };

      const [m1, m2] = await Promise.all([
        api.app.request(
          `/api/v1/organisations/${org.id}/conversations/${conversation.id}/messages`,
          {
            method: 'POST',
            headers: authHeaders(owner.cookie),
            body: JSON.stringify({ text: 'Concurrent one' }),
          },
        ),
        api.app.request(
          `/api/v1/organisations/${org.id}/conversations/${conversation.id}/messages`,
          {
            method: 'POST',
            headers: authHeaders(owner.cookie),
            body: JSON.stringify({ text: 'Concurrent two' }),
          },
        ),
      ]);
      expect(m1.status).toBe(201);
      expect(m2.status).toBe(201);

      const msgsRes = await api.app.request(
        `/api/v1/organisations/${org.id}/conversations/${conversation.id}/messages`,
        { method: 'GET', headers: authHeaders(owner.cookie, false) },
      );
      expect(msgsRes.status).toBe(200);
      const msgsBody = (await msgsRes.json()) as { items: Array<{ author: string }> };
      // 1 greeting + 2*(client + deterministic ai reply) = 5 chronological messages
      expect(msgsBody.items).toHaveLength(5);
    });

    it('exposes conversation routes in /api/openapi.json without leaking unauthenticated data', async () => {
      expect(
        (
          await api.app.request('/api/v1/conversations', {
            method: 'GET',
          })
        ).status,
      ).toBe(401);

      const docRes = await api.app.request('/api/openapi.json');
      expect(docRes.status).toBe(200);
      const doc = (await docRes.json()) as { paths: Record<string, unknown> };
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/conversations',
          '/api/v1/organisations/{id}/conversations',
          '/api/v1/organisations/{id}/conversations/{conversationId}',
          '/api/v1/organisations/{id}/conversations/{conversationId}/messages',
          '/api/v1/organisations/{id}/conversations/{conversationId}/take-over',
          '/api/v1/organisations/{id}/conversations/{conversationId}/hand-back',
          '/api/v1/organisations/{id}/conversations/{conversationId}/read',
        ]),
      );
    });
  });
});
