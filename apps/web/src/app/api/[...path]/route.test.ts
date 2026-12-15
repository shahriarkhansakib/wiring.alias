import { createApiApp, createContainer, parseEnv } from '@alias/api';
import {
  ApiErrorEnvelopeSchema,
  HealthOkResponseSchema,
  HealthUnavailableResponseSchema,
} from '@alias/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT } from './route';
import { type ApiRuntime, getApiRuntime, resetApiRuntimeForTests } from './runtime';

const WEB_ORIGIN = 'http://localhost:3000';

function buildTestRuntime(
  options: {
    ping?: () => Promise<void>;
    nodeEnv?: 'development' | 'test' | 'production';
    rateLimitEnabled?: boolean;
  } = {},
): ApiRuntime {
  const nodeEnv = options.nodeEnv ?? 'test';
  const parsed = parseEnv({
    NODE_ENV: nodeEnv,
    DATABASE_URL: 'postgresql://alias:alias@127.0.0.1:1/alias',
    BETTER_AUTH_SECRET: 'a-test-secret-that-is-at-least-32-characters-long',
    ...(nodeEnv === 'production'
      ? {
          WEB_ORIGIN: 'https://app.example',
          BETTER_AUTH_URL: 'https://app.example',
          TRUSTED_ORIGINS: 'https://app.example',
        }
      : {}),
    LOG_LEVEL: 'silent',
  });
  if (!parsed.ok) throw new Error(parsed.message);

  const container = createContainer(parsed.config, {
    mailer: { async sendEmail() {} },
    rateLimitEnabled: options.rateLimitEnabled ?? false,
    ...(options.ping ? { database: { connectionTimeoutMs: 200 } } : {}),
  });

  const effectiveContainer = options.ping
    ? {
        ...container,
        database: {
          ...container.database,
          ping: options.ping,
        },
      }
    : container;

  const { app } = createApiApp(effectiveContainer);
  return { container, app };
}

afterEach(async () => {
  await resetApiRuntimeForTests();
});

describe('apps/web /api/[...path] route handler', () => {
  describe('happy paths', () => {
    it('returns 200 on GET /api/health when the database ping succeeds', async () => {
      getApiRuntime(() => buildTestRuntime({ ping: async () => {} }));

      const response = await GET(new Request(`${WEB_ORIGIN}/api/health`));

      expect(response.status).toBe(200);
      const body = HealthOkResponseSchema.parse(await response.json());
      expect(body).toMatchObject({
        status: 'ok',
        service: 'alias-api',
        database: 'connected',
      });
    });

    it('creates the container once per process and reuses it across requests', async () => {
      const factory = vi.fn(() => buildTestRuntime({ ping: async () => {} }));
      const first = getApiRuntime(factory);
      const second = getApiRuntime(factory);

      expect(first).toBe(second);
      expect(factory).toHaveBeenCalledTimes(1);

      const res1 = await GET(new Request(`${WEB_ORIGIN}/api/health`));
      const res2 = await GET(new Request(`${WEB_ORIGIN}/api/openapi.json`));
      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(factory).toHaveBeenCalledTimes(1);
    });

    it('serves /api/openapi.json and /api/docs in non-production', async () => {
      getApiRuntime(() => buildTestRuntime({ ping: async () => {}, nodeEnv: 'development' }));

      const specRes = await GET(new Request(`${WEB_ORIGIN}/api/openapi.json`));
      expect(specRes.status).toBe(200);

      const docsRes = await GET(new Request(`${WEB_ORIGIN}/api/docs`));
      expect(docsRes.status).toBe(200);
    });

    it('dispatches GET, POST, PUT, PATCH, DELETE, OPTIONS and HEAD through app.fetch', async () => {
      const fetchSpy = vi.fn(async (req: Request) => new Response(req.method, { status: 200 }));
      getApiRuntime(() => ({
        container: { async close() {} } as ApiRuntime['container'],
        app: { fetch: fetchSpy } as unknown as ApiRuntime['app'],
      }));

      const handlers = [
        ['GET', GET],
        ['POST', POST],
        ['PUT', PUT],
        ['PATCH', PATCH],
        ['DELETE', DELETE],
        ['OPTIONS', OPTIONS],
        ['HEAD', HEAD],
      ] as const;

      for (const [method, handler] of handlers) {
        const res = await handler(new Request(`${WEB_ORIGIN}/api/v1/me`, { method }));
        expect(res.status).toBe(200);
      }
      expect(fetchSpy).toHaveBeenCalledTimes(handlers.length);
    });
  });

  describe('edge cases', () => {
    it('returns 404 for /api/docs in production', async () => {
      getApiRuntime(() => buildTestRuntime({ ping: async () => {}, nodeEnv: 'production' }));

      const docsRes = await GET(new Request('https://app.example/api/docs'));
      expect(docsRes.status).toBe(404);
      const specRes = await GET(new Request('https://app.example/api/openapi.json'));
      expect(specRes.status).toBe(200);
    });

    it('passes x-real-ip through to the API and ignores forged x-alias-client-ip', async () => {
      const seenIps: Array<string | null> = [];
      getApiRuntime(() => ({
        container: { async close() {} } as ApiRuntime['container'],
        app: {
          fetch: async (req: Request) => {
            seenIps.push(req.headers.get('x-real-ip'));
            return new Response('ok', { status: 200 });
          },
        } as unknown as ApiRuntime['app'],
      }));

      await POST(
        new Request(`${WEB_ORIGIN}/api/auth/sign-in/email`, {
          method: 'POST',
          headers: {
            'x-real-ip': '203.0.113.10',
            'x-alias-client-ip': '192.0.2.99',
          },
        }),
      );
      await POST(
        new Request(`${WEB_ORIGIN}/api/auth/sign-in/email`, {
          method: 'POST',
          headers: {
            'x-real-ip': '203.0.113.11',
            'x-alias-client-ip': '192.0.2.99',
          },
        }),
      );

      expect(seenIps).toEqual(['203.0.113.10', '203.0.113.11']);
    });
  });

  describe('error cases', () => {
    it('returns 503 with the unavailable body on /api/health when the database is down', async () => {
      getApiRuntime(() =>
        buildTestRuntime({
          ping: async () => {
            throw new Error('connect ECONNREFUSED 127.0.0.1:1');
          },
        }),
      );

      const res = await GET(new Request(`${WEB_ORIGIN}/api/health`));

      expect(res.status).toBe(503);
      const json = (await res.json()) as Record<string, unknown>;
      expect(json).not.toHaveProperty('error');
      const body = HealthUnavailableResponseSchema.parse(json);
      expect(body).toMatchObject({
        status: 'unavailable',
        service: 'alias-api',
        database: 'disconnected',
      });
    });

    it('returns the standard error envelope on non-health API errors when the database is down', async () => {
      getApiRuntime(() => {
        const base = buildTestRuntime();
        const failingContainer: ApiRuntime['container'] = {
          ...base.container,
          authn: {
            ...base.container.authn,
            sessionResolver: {
              async resolveSession() {
                throw Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), {
                  code: 'ECONNREFUSED',
                });
              },
            },
          },
        };
        const { app } = createApiApp(failingContainer);
        return { container: failingContainer, app };
      });

      const res = await GET(new Request(`${WEB_ORIGIN}/api/v1/me`));

      expect(res.status).toBe(503);
      const body = ApiErrorEnvelopeSchema.parse(await res.json());
      expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(body.error.requestId).toBeTruthy();

      const notFoundRes = await GET(new Request(`${WEB_ORIGIN}/api/unknown`));
      expect(notFoundRes.status).toBe(404);
      const notFoundBody = ApiErrorEnvelopeSchema.parse(await notFoundRes.json());
      expect(notFoundBody.error.code).toBe('NOT_FOUND');
    });
  });
});
