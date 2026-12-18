import { describe, expect, it, vi } from 'vitest';
import type { Logger } from '../../../shared/logger.js';
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_WARN_INTERVAL_MS,
  createClientIpGuard,
  parseSingleIp,
  REAL_IP_HEADER,
  resolveClientIp,
  withResolvedClientIp,
} from './client-ip.js';

const CLIENT = '203.0.113.10';
const FORGED = '192.0.2.99';

function headers(values: Record<string, string>): Headers {
  return new Headers(values);
}

function fakeLogger() {
  const logger = { debug: vi.fn(), warn: vi.fn() };
  return { logger, asLogger: logger as unknown as Logger };
}

function authRequest(values: Record<string, string>, body?: string): Request {
  return new Request('http://api.test/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...values },
    body,
  });
}

describe('client IP resolution', () => {
  describe('happy paths', () => {
    it('uses x-real-ip for an IPv4 visitor', () => {
      expect(resolveClientIp(headers({ [REAL_IP_HEADER]: CLIENT }))).toEqual({
        ip: CLIENT,
        source: 'real-ip',
      });
    });

    it('accepts an IPv6 client IP from x-real-ip', () => {
      const ipv6 = '2001:db8:85a3::8a2e:370:7334';
      expect(resolveClientIp(headers({ [REAL_IP_HEADER]: ipv6 }))).toEqual({
        ip: ipv6,
        source: 'real-ip',
      });
    });

    it('hands Better Auth exactly one IP header and strips forged/raw IP headers', () => {
      const prepared = withResolvedClientIp(
        authRequest({
          [CLIENT_IP_HEADER]: FORGED,
          [REAL_IP_HEADER]: CLIENT,
          'x-forwarded-for': '192.0.2.1, 192.0.2.2',
          'x-vercel-forwarded-for': '192.0.2.3',
          'x-alias-proxy-secret': 'leftover-secret',
          cookie: 'a=b',
        }),
        CLIENT,
      );
      expect(prepared.headers.get(CLIENT_IP_HEADER)).toBe(CLIENT);
      expect(prepared.headers.get(REAL_IP_HEADER)).toBeNull();
      expect(prepared.headers.get('x-forwarded-for')).toBeNull();
      expect(prepared.headers.get('x-vercel-forwarded-for')).toBeNull();
      expect(prepared.headers.get('x-alias-proxy-secret')).toBeNull();
      expect(prepared.headers.get('cookie')).toBe('a=b');
    });

    it('keeps the method, URL and body of the request', async () => {
      const prepared = withResolvedClientIp(authRequest({}, '{"email":"a@example.com"}'), CLIENT);
      expect(prepared.method).toBe('POST');
      expect(prepared.url).toBe('http://api.test/api/auth/sign-in/email');
      expect(await prepared.text()).toBe('{"email":"a@example.com"}');
    });

    it('copies a GET request without a body', () => {
      const prepared = withResolvedClientIp(
        new Request('http://api.test/api/auth/get-session', {
          method: 'GET',
          headers: { cookie: 'a=b', [REAL_IP_HEADER]: CLIENT },
        }),
        CLIENT,
      );
      expect(prepared.method).toBe('GET');
      expect(prepared.url).toBe('http://api.test/api/auth/get-session');
      expect(prepared.body).toBeNull();
      expect(prepared.headers.get(CLIENT_IP_HEADER)).toBe(CLIENT);
      expect(prepared.headers.get(REAL_IP_HEADER)).toBeNull();
      expect(prepared.headers.get('cookie')).toBe('a=b');
    });

    it('logs the source and IP at debug, never at warn or above when present', () => {
      const { logger, asLogger } = fakeLogger();
      const prepare = createClientIpGuard({ logger: asLogger, nodeEnv: 'production' });
      prepare(authRequest({ [REAL_IP_HEADER]: CLIENT }), 'req-1');
      expect(logger.debug).toHaveBeenCalledWith(
        { requestId: 'req-1', source: 'real-ip', clientIp: CLIENT },
        'Auth request client IP resolved',
      );
      expect(logger.warn).not.toHaveBeenCalled();
    });
  });

  describe('edge cases', () => {
    it('resolves no IP without x-real-ip, so Better Auth keeps its local fallback', () => {
      const prepared = withResolvedClientIp(
        authRequest({ [CLIENT_IP_HEADER]: FORGED, 'x-forwarded-for': '192.0.2.1' }),
        null,
      );
      expect(prepared.headers.get(CLIENT_IP_HEADER)).toBeNull();
      expect(prepared.headers.get('x-forwarded-for')).toBeNull();
      expect(resolveClientIp(headers({}))).toEqual({
        ip: null,
        source: 'none',
      });
    });

    it('copies a request-like object that is not a Request instance', async () => {
      const bodyStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"email":"a@example.com"}'));
          controller.close();
        },
      });
      const requestLike = {
        url: 'http://api.test/api/auth/sign-in/email',
        method: 'POST',
        headers: new Headers({
          'content-type': 'application/json',
          [REAL_IP_HEADER]: CLIENT,
          'x-forwarded-for': FORGED,
        }),
        body: bodyStream,
      } as unknown as Request;

      expect(requestLike instanceof Request).toBe(false);
      const prepared = withResolvedClientIp(requestLike, CLIENT);
      expect(prepared instanceof Request).toBe(true);
      expect(prepared.url).toBe('http://api.test/api/auth/sign-in/email');
      expect(prepared.method).toBe('POST');
      expect(await prepared.text()).toBe('{"email":"a@example.com"}');
      expect(prepared.headers.get(CLIENT_IP_HEADER)).toBe(CLIENT);
      expect(prepared.headers.get('x-forwarded-for')).toBeNull();
      expect(prepared.headers.get(REAL_IP_HEADER)).toBeNull();
      expect(prepared.headers.get('content-type')).toBe('application/json');
    });

    it('copies a HEAD request without a body', () => {
      const prepared = withResolvedClientIp(
        new Request('http://api.test/api/auth/ok', {
          method: 'HEAD',
          headers: { [REAL_IP_HEADER]: CLIENT, 'x-forwarded-for': FORGED },
        }),
        CLIENT,
      );
      expect(prepared.method).toBe('HEAD');
      expect(prepared.url).toBe('http://api.test/api/auth/ok');
      expect(prepared.body).toBeNull();
      expect(prepared.headers.get(CLIENT_IP_HEADER)).toBe(CLIENT);
      expect(prepared.headers.get('x-forwarded-for')).toBeNull();
    });

    it('copies a POST request with an empty body', async () => {
      const withoutBody = withResolvedClientIp(authRequest({ [REAL_IP_HEADER]: CLIENT }), CLIENT);
      expect(withoutBody.method).toBe('POST');
      expect(await withoutBody.text()).toBe('');
      expect(withoutBody.headers.get(CLIENT_IP_HEADER)).toBe(CLIENT);

      const withEmptyBody = withResolvedClientIp(
        authRequest({ [REAL_IP_HEADER]: CLIENT }, ''),
        CLIENT,
      );
      expect(withEmptyBody.method).toBe('POST');
      expect(await withEmptyBody.text()).toBe('');
      expect(withEmptyBody.headers.get(CLIENT_IP_HEADER)).toBe(CLIENT);
    });

    it('does not warn in development or test when x-real-ip is absent', () => {
      const { logger, asLogger } = fakeLogger();
      const prepare = createClientIpGuard({ logger: asLogger, nodeEnv: 'development' });
      prepare(authRequest({}), 'req-dev');
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('trims whitespace around a single IP', () => {
      expect(parseSingleIp(`  ${CLIENT}  `)).toBe(CLIENT);
    });

    it('accepts an IPv4-mapped IPv6 address', () => {
      expect(parseSingleIp('::ffff:192.0.2.1')).toBe('::ffff:192.0.2.1');
    });

    it('warns at most once per interval in production when x-real-ip is missing, then again after it', () => {
      const { logger, asLogger } = fakeLogger();
      let now = 1_000_000;
      const prepare = createClientIpGuard({
        logger: asLogger,
        nodeEnv: 'production',
        now: () => now,
      });

      for (let i = 0; i < 20; i += 1) prepare(authRequest({}), null);
      expect(logger.warn).toHaveBeenCalledTimes(1);

      now += CLIENT_IP_WARN_INTERVAL_MS - 1;
      prepare(authRequest({}), null);
      expect(logger.warn).toHaveBeenCalledTimes(1);

      now += 1;
      prepare(authRequest({}), null);
      expect(logger.warn).toHaveBeenCalledTimes(2);
    });
  });

  describe('error cases', () => {
    it('ignores a forged x-alias-client-ip or x-forwarded-for header', () => {
      expect(
        resolveClientIp(
          headers({
            [CLIENT_IP_HEADER]: FORGED,
            'x-forwarded-for': '192.0.2.1',
          }),
        ),
      ).toEqual({ ip: null, source: 'none' });

      expect(
        resolveClientIp(
          headers({
            [CLIENT_IP_HEADER]: FORGED,
            'x-forwarded-for': '192.0.2.1',
            [REAL_IP_HEADER]: CLIENT,
          }),
        ),
      ).toEqual({ ip: CLIENT, source: 'real-ip' });
    });

    it.each([
      ['an IPv6 zone id', 'fe80::1%eth0'],
      ['a port', '203.0.113.1:443'],
      ['a CIDR range', '203.0.113.0/24'],
      ['a list', '203.0.113.1, 203.0.113.2'],
      ['an empty value', ''],
      ['a hostname', 'localhost'],
    ])('rejects %s', (_label, value) => {
      expect(parseSingleIp(value)).toBeNull();
    });

    it('throws a TypeError when the request has an invalid URL', () => {
      const invalid = {
        url: 'not-a-valid-url',
        method: 'POST',
        headers: new Headers(),
        body: null,
      } as unknown as Request;
      expect(() => withResolvedClientIp(invalid, CLIENT)).toThrow(TypeError);
    });
  });
});
