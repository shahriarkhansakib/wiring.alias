import { randomInt } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { loadEnv } from '../shared/env.js';
import type { MailerPort } from '../shared/ports.js';

const WEB_ORIGIN = 'http://localhost:3000';
/** `/sign-in/*` allows 10 per minute (AUTH_RATE_LIMIT_RULES). */
const SIGN_IN_MAX = 10;

type ApiApp = ReturnType<typeof createApiApp>['app'];

/**
 * Distinct documentation-range IPv4 addresses (RFC 5737), one per call: buckets persist in the
 * database for the whole run, so two tests must never draw the same address. The random start
 * only varies the addresses between runs.
 */
let nextHost = randomInt(1, 100);
function randomIpv4(): string {
  nextHost += 1;
  return `203.0.113.${nextHost}`;
}

/** A documentation-range IPv6 (RFC 3849) in its own random /64, the unit Better Auth keys on. */
function randomIpv6Network(): string {
  const group = () => randomInt(0, 0x10000).toString(16);
  return `2001:db8:${group()}:${group()}`;
}

/** Two distinct random documentation IPv4 addresses. */
function twoIpv4(): [string, string] {
  const first = randomInt(1, 254);
  return [`198.51.100.${first}`, `198.51.100.${first + 1}`];
}

describe('client IP for rate limits (single process)', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: WEB_ORIGIN,
    WEB_ORIGIN,
    TRUSTED_ORIGINS: WEB_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    LOG_LEVEL: 'silent',
  });
  const mailer: MailerPort = { async sendEmail() {} };

  let container: AppContainer;
  let app: ApiApp;

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer, rateLimitEnabled: true });
    app = createApiApp(container).app;
  });

  afterAll(async () => {
    await container?.close();
  });

  async function signIn(headers: Record<string, string>): Promise<Response> {
    return app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: WEB_ORIGIN, ...headers },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'Wrong1234!' }),
    });
  }

  async function statuses(count: number, headers: (attempt: number) => Record<string, string>) {
    const result: number[] = [];
    for (let attempt = 0; attempt < count; attempt += 1) {
      result.push((await signIn(headers(attempt))).status);
    }
    return result;
  }

  /** `max` answers that are not 429, then a 429. */
  async function expectOwnBucket(headers: Record<string, string>) {
    const answers = await statuses(SIGN_IN_MAX + 1, () => headers);
    expect(answers.slice(0, SIGN_IN_MAX)).not.toContain(429);
    expect(answers[SIGN_IN_MAX]).toBe(429);
  }

  describe('happy paths', () => {
    it('gives two client IPs on x-real-ip their own sign-in buckets', async () => {
      const [first, second] = twoIpv4();
      await expectOwnBucket({ 'x-real-ip': first });
      // The first client is limited; the second still has its full allowance.
      expect((await signIn({ 'x-real-ip': first })).status).toBe(429);
      await expectOwnBucket({ 'x-real-ip': second });
    });
  });

  describe('edge cases', () => {
    it('gives an IPv6 client its own bucket', async () => {
      await expectOwnBucket({ 'x-real-ip': `${randomIpv6Network()}::1` });
    });

    it('puts two IPv6 addresses of the same /64 in one bucket (Better Auth default)', async () => {
      const network = randomIpv6Network();
      await statuses(SIGN_IN_MAX, () => ({ 'x-real-ip': `${network}::1` }));
      expect((await signIn({ 'x-real-ip': `${network}::2` })).status).toBe(429);
    });
  });

  describe('error cases', () => {
    it('ignores forged x-alias-client-ip and x-forwarded-for: rotating them 20 times still hits 429', async () => {
      const callerIp = randomIpv4();
      const answers = await statuses(20, (attempt) => ({
        'x-alias-client-ip': `192.0.2.${attempt + 1}`,
        'x-forwarded-for': `192.0.2.${attempt + 100}`,
        'x-real-ip': callerIp,
      }));
      expect(answers.slice(0, SIGN_IN_MAX)).not.toContain(429);
      expect(answers.slice(SIGN_IN_MAX)).toEqual(Array(20 - SIGN_IN_MAX).fill(429));
    });
  });
});
