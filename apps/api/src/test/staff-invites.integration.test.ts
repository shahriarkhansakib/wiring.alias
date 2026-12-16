import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { auditLogs, platformInvites, platformRoleAssignments, roles } from '../db/schema.js';
import { INVITE_INVALID_MESSAGE } from '../modules/platform-admin/application/staff-invites.js';
import { hashInviteToken } from '../modules/platform-admin/domain/invite-token.js';
import { loadEnv } from '../shared/env.js';
import { ConflictError, ValidationError } from '../shared/errors.js';
import { generateId } from '../shared/id.js';
import { openTestDatabase, type TestDatabase } from './database.js';
import { extractSecretFromTotpUri, generateTotpCode } from './totp.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

function extractCookiePairs(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join('; ');
}

function mergeCookieHeaders(existing: string, incomingResponse: Response): string {
  const jar = new Map<string, string>();
  for (const part of existing
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const eqIndex = part.indexOf('=');
    if (eqIndex > 0) {
      jar.set(part.slice(0, eqIndex), part.slice(eqIndex + 1));
    }
  }
  for (const setCookie of incomingResponse.headers.getSetCookie()) {
    const first = setCookie.split(';')[0]?.trim();
    if (!first) continue;
    const eqIndex = first.indexOf('=');
    if (eqIndex > 0) {
      const name = first.slice(0, eqIndex);
      const value = first.slice(eqIndex + 1);
      if (value.length === 0) {
        jar.delete(name);
      } else {
        jar.set(name, value);
      }
    }
  }
  return Array.from(jar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

describe('First super admin & staff invites PostgreSQL integration', () => {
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

  async function signUpAndSignIn(name: string, email: string, password: string): Promise<string> {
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
    expect(cookie.length).toBeGreaterThan(0);
    return cookie;
  }

  async function enrollTotp(cookie: string, password: string): Promise<string> {
    const enableRes = await api.app.request('/api/auth/two-factor/enable', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TRUSTED_ORIGIN,
        cookie,
      },
      body: JSON.stringify({ password }),
    });
    expect(enableRes.status).toBe(200);
    let nextCookie = mergeCookieHeaders(cookie, enableRes);
    const enableData = (await enableRes.json()) as { totpURI: string };
    const code = generateTotpCode(extractSecretFromTotpUri(enableData.totpURI));

    const verifyRes = await api.app.request('/api/auth/two-factor/verify-totp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TRUSTED_ORIGIN,
        cookie: nextCookie,
      },
      body: JSON.stringify({ code }),
    });
    expect(verifyRes.status).toBe(200);
    nextCookie = mergeCookieHeaders(nextCookie, verifyRes);
    return nextCookie;
  }

  let superCookie = '';
  const superPassword = 'SuperPassword123!';

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: { async sendEmail() {} } });
    database = openTestDatabase(env);
    api = createApiApp(container);

    const superEmail = 'founder@example.com';
    superCookie = await signUpAndSignIn('Founder Admin', superEmail, superPassword);
    const boot = await container.platformAdmin.bootstrapSuperAdmin(superEmail);
    expect(boot.outcome).toBe('created');
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('enforces 2FA for bootstrapped super_admin, then creates and accepts a staff invite granting only platform_admin', async () => {
      // Un-enrolled super_admin sees mfaRequired=true and is blocked from /api/v1/platform/invites
      const accessBefore = await api.app.request('/api/v1/access-context', {
        headers: { cookie: superCookie },
      });
      expect(accessBefore.status).toBe(200);
      expect(await accessBefore.json()).toMatchObject({
        principalType: 'admin',
        platformRoleKey: 'super_admin',
        requirePlatformMfa: true,
        mfaRequired: true,
      });

      const blockedCreate = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
      });
      expect(blockedCreate.status).toBe(403);
      expect((await blockedCreate.json()) as { error: { code: string } }).toMatchObject({
        error: { code: 'PLATFORM_MFA_REQUIRED' },
      });

      // Enroll TOTP -> unlocks platform endpoints
      superCookie = await enrollTotp(superCookie, superPassword);

      const createRes = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 48 }),
      });
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as {
        invite: { id: string; roleKey: string; status: string };
        token: string;
      };
      expect(created.invite.roleKey).toBe('platform_admin');
      expect(created.invite.status).toBe('pending');
      expect(created.token.length).toBeGreaterThan(20);

      // Raw token is never stored in DB; only SHA-256 hash is stored
      const [inviteRow] = await database.db
        .select()
        .from(platformInvites)
        .where(eq(platformInvites.id, created.invite.id));
      expect(inviteRow).toBeDefined();
      expect(inviteRow?.tokenHash).toBe(hashInviteToken(created.token));
      expect(inviteRow?.tokenHash).not.toBe(created.token);

      // Any signed-in user (different email) opens preview & accepts
      const staffPassword = 'StaffPassword123!';
      let staffCookie = await signUpAndSignIn(
        'Staff Operator',
        'operator-invite@example.com',
        staffPassword,
      );

      const previewRes = await api.app.request('/api/v1/platform/invites/preview', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: staffCookie,
        },
        body: JSON.stringify({ token: created.token }),
      });
      expect(previewRes.status).toBe(200);
      expect(await previewRes.json()).toMatchObject({
        valid: true,
        roleKey: 'platform_admin',
      });

      const acceptRes = await api.app.request('/api/v1/platform/invites/accept', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: staffCookie,
        },
        body: JSON.stringify({ token: created.token }),
      });
      expect(acceptRes.status).toBe(200);
      expect(await acceptRes.json()).toMatchObject({
        roleKey: 'platform_admin',
      });

      // Staff member enrolls 2FA and can read /platform/status, but CANNOT create/list invites
      staffCookie = await enrollTotp(staffCookie, staffPassword);
      const statusRes = await api.app.request('/api/v1/platform/status', {
        headers: { cookie: staffCookie },
      });
      expect(statusRes.status).toBe(200);

      const listForbidden = await api.app.request('/api/v1/platform/invites', {
        headers: { cookie: staffCookie },
      });
      expect(listForbidden.status).toBe(403);

      // Audit logs contain created + accepted
      const logs = await database.db.select().from(auditLogs);
      expect(logs.some((row) => row.action === 'platform.invite.created')).toBe(true);
      expect(logs.some((row) => row.action === 'platform.invite.accepted')).toBe(true);
    });

    it('revokes a link before and after someone previews it', async () => {
      // Create invite A and revoke before anyone opens it
      const createARes = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
      });
      expect(createARes.status).toBe(201);
      const inviteA = (await createARes.json()) as { invite: { id: string }; token: string };

      const revokeARes = await api.app.request(
        `/api/v1/platform/invites/${inviteA.invite.id}/revoke`,
        {
          method: 'POST',
          headers: { origin: TRUSTED_ORIGIN, cookie: superCookie },
        },
      );
      expect(revokeARes.status).toBe(200);
      expect((await revokeARes.json()) as { invite: { status: string } }).toMatchObject({
        invite: { status: 'revoked' },
      });

      // Create invite B, someone previews it, then super_admin revokes it before acceptance
      const createBRes = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
      });
      const inviteB = (await createBRes.json()) as { invite: { id: string }; token: string };

      const viewerCookie = await signUpAndSignIn(
        'Viewer User',
        'viewer-revoke@example.com',
        'ViewerPass123!',
      );
      const previewB = await api.app.request('/api/v1/platform/invites/preview', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: viewerCookie,
        },
        body: JSON.stringify({ token: inviteB.token }),
      });
      expect(previewB.status).toBe(200);

      const revokeBRes = await api.app.request(
        `/api/v1/platform/invites/${inviteB.invite.id}/revoke`,
        {
          method: 'POST',
          headers: { origin: TRUSTED_ORIGIN, cookie: superCookie },
        },
      );
      expect(revokeBRes.status).toBe(200);

      const acceptBRes = await api.app.request('/api/v1/platform/invites/accept', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: viewerCookie,
        },
        body: JSON.stringify({ token: inviteB.token }),
      });
      expect(acceptBRes.status).toBe(400);
      expect(await acceptBRes.json()).toMatchObject({
        error: { code: 'VALIDATION_ERROR', message: INVITE_INVALID_MESSAGE },
      });
    });
  });

  describe('edge cases', () => {
    it('refuses an expired invite link with the generic message', async () => {
      const createRes = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
      });
      const created = (await createRes.json()) as { invite: { id: string }; token: string };

      await database.db
        .update(platformInvites)
        .set({ expiresAt: new Date(Date.now() - 60_000) })
        .where(eq(platformInvites.id, created.invite.id));

      const userCookie = await signUpAndSignIn(
        'Expired Tester',
        'expired-tester@example.com',
        'ExpiredPass123!',
      );
      const previewRes = await api.app.request('/api/v1/platform/invites/preview', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: userCookie,
        },
        body: JSON.stringify({ token: created.token }),
      });
      expect(previewRes.status).toBe(400);
      expect(await previewRes.json()).toMatchObject({
        error: { code: 'VALIDATION_ERROR', message: INVITE_INVALID_MESSAGE },
      });
    });

    it('allows only the first of two concurrent acceptances on the same invite link', async () => {
      const createRes = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
      });
      const created = (await createRes.json()) as { invite: { id: string }; token: string };

      const cookieA = await signUpAndSignIn('Racer A', 'racer-a@example.com', 'RacerPass123!');
      const cookieB = await signUpAndSignIn('Racer B', 'racer-b@example.com', 'RacerPass123!');

      const [resA, resB] = await Promise.all([
        api.app.request('/api/v1/platform/invites/accept', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: TRUSTED_ORIGIN,
            cookie: cookieA,
          },
          body: JSON.stringify({ token: created.token }),
        }),
        api.app.request('/api/v1/platform/invites/accept', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: TRUSTED_ORIGIN,
            cookie: cookieB,
          },
          body: JSON.stringify({ token: created.token }),
        }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 400]);
    });
  });

  describe('error cases', () => {
    it('blocks non-admin users from creating, listing, or revoking invites', async () => {
      const clientCookie = await signUpAndSignIn(
        'Regular Client',
        'client-no-invite@example.com',
        'ClientPass123!',
      );

      expect(
        (await api.app.request('/api/v1/platform/invites', { headers: { cookie: clientCookie } }))
          .status,
      ).toBe(403);
      expect(
        (
          await api.app.request('/api/v1/platform/invites', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              origin: TRUSTED_ORIGIN,
              cookie: clientCookie,
            },
            body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.app.request(`/api/v1/platform/invites/${generateId()}/revoke`, {
            method: 'POST',
            headers: { origin: TRUSTED_ORIGIN, cookie: clientCookie },
          })
        ).status,
      ).toBe(403);
    });

    it('refuses guessed or altered tokens with the generic invalid invite message', async () => {
      const createRes = await api.app.request('/api/v1/platform/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: superCookie,
        },
        body: JSON.stringify({ roleKey: 'platform_admin', expiresInHours: 24 }),
      });
      const created = (await createRes.json()) as { token: string };
      const alteredToken = `${created.token.slice(0, -1)}${created.token.endsWith('a') ? 'b' : 'a'}`;

      const testerCookie = await signUpAndSignIn(
        'Guesser',
        'guesser@example.com',
        'GuesserPass123!',
      );

      for (const badToken of ['completely-guessed-token', alteredToken]) {
        const res = await api.app.request('/api/v1/platform/invites/accept', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: TRUSTED_ORIGIN,
            cookie: testerCookie,
          },
          body: JSON.stringify({ token: badToken }),
        });
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: { code: 'VALIDATION_ERROR', message: INVITE_INVALID_MESSAGE },
        });
      }
    });

    it('refuses a second active super_admin via bootstrap or super_admin invite', async () => {
      const candidateEmail = 'second-super@example.com';
      await signUpAndSignIn('Second Super', candidateEmail, 'SecondSuper123!');

      await expect(
        container.platformAdmin.bootstrapSuperAdmin(candidateEmail),
      ).rejects.toBeInstanceOf(ConflictError);

      // Even if a super_admin invite row existed in DB, acceptStaffInvite refuses it and leaves the active super_admin unchanged
      const [superRole] = await database.db
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.key, 'super_admin'));
      if (!superRole) throw new Error('Expected super_admin role');

      const rawToken = 'forced-super-admin-invite-token';
      await database.db.insert(platformInvites).values({
        id: generateId(),
        tokenHash: hashInviteToken(rawToken),
        roleId: superRole.id,
        roleKey: 'super_admin',
        expiresAt: new Date(Date.now() + 3600_000),
      });

      const candidateCookie = await signUpAndSignIn(
        'Another Candidate',
        'another-super@example.com',
        'AnotherPass123!',
      );
      const acceptRes = await api.app.request('/api/v1/platform/invites/accept', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TRUSTED_ORIGIN,
          cookie: candidateCookie,
        },
        body: JSON.stringify({ token: rawToken }),
      });
      expect(acceptRes.status).toBe(409);

      const activeSupers = await database.db
        .select()
        .from(platformRoleAssignments)
        .where(eq(platformRoleAssignments.roleKey, 'super_admin'));
      expect(activeSupers).toHaveLength(1);
      expect(ValidationError).toBeDefined();
    });
  });
});
