import type { MiddlewareHandler } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createErrorHandler } from '../../../shared/http/error-handler.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import { createLogger } from '../../../shared/logger.js';
import type { BriefsUseCases } from '../application/use-cases.js';
import { createBriefsRouter } from './routes.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000020';
const BRIEF_ID = '01955e6a-0000-7000-8000-000000000030';
const USER_ID = '01955e6a-0000-7000-8000-000000000040';
const NOW = '2026-12-20T10:00:00.000Z';

function makeBriefDto(overrides: Record<string, unknown> = {}) {
  return {
    id: BRIEF_ID,
    organisationId: ORG_ID,
    campaignId: CAMPAIGN_ID,
    version: 1,
    status: 'client_review',
    businessName: 'Kanchan Bake House',
    offer: 'Custom cakes for birthdays and celebrations',
    goal: 'More orders through Facebook and Instagram messages',
    audience: {
      areas: ['Dhanmondi'],
      ageRange: { min: 22, max: 45 },
      interests: ['Birthday parties'],
    },
    budget: 3_000_000,
    durationDays: 14,
    keyMessage: 'Custom cakes, baked at home and delivered to your door',
    tone: 'Warm and friendly',
    createdByUserId: USER_ID,
    staffApprovedByUserId: USER_ID,
    staffApprovedAt: NOW,
    clientDecision: null,
    clientDecidedByUserId: null,
    clientDecidedAt: null,
    clientComment: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function buildTestRouter(authenticated = true) {
  const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (!authenticated) {
      throw new UnauthorizedError();
    }
    c.set('auth', {
      userId: USER_ID,
      sessionId: '01955e6a-0000-7000-8000-000000000099',
      email: 'staff@example.com',
      name: 'Nusrat Jahan',
      emailVerified: true,
      mfaEnabled: false,
    });
    c.set('requestId', 'req-test');
    await next();
  };

  const briefs: BriefsUseCases = {
    listBriefQueue: vi.fn().mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    }),
    getBrief: vi.fn().mockResolvedValue({ brief: makeBriefDto() }),
    getLatestBrief: vi.fn().mockResolvedValue({ brief: makeBriefDto() }),
    listBriefs: vi.fn().mockResolvedValue({ items: [makeBriefDto()], total: 1 }),
    generateBrief: vi.fn().mockResolvedValue({ brief: makeBriefDto({ status: 'staff_review' }) }),
    approveBrief: vi.fn().mockResolvedValue({ brief: makeBriefDto({ status: 'approved' }) }),
    requestBriefChanges: vi.fn().mockResolvedValue({
      brief: makeBriefDto({ status: 'changes_requested', clientDecision: 'changes_requested' }),
      nextVersion: makeBriefDto({ id: '01955e6a-0000-7000-8000-000000000031', version: 2 }),
    }),
  };

  const app = createOpenAPIApp();
  app.route('/', createBriefsRouter({ requireAuth, briefs }));
  app.onError(createErrorHandler({ logger: createLogger('silent') }));
  return { app, briefs };
}

describe('briefs HTTP routes', () => {
  it('supports POST /approve with empty body, {}, and { internalOnly: true }', async () => {
    const { app, briefs } = buildTestRouter(true);

    const noBodyRes = await app.request(
      `/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_ID}/approve`,
      {
        method: 'POST',
      },
    );
    expect(noBodyRes.status).toBe(200);
    expect(briefs.approveBrief).toHaveBeenLastCalledWith(
      expect.objectContaining({ internalOnly: undefined }),
    );

    const emptyJsonRes = await app.request(
      `/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_ID}/approve`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      },
    );
    expect(emptyJsonRes.status).toBe(200);

    const internalRes = await app.request(
      `/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_ID}/approve`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ internalOnly: true }),
      },
    );
    expect(internalRes.status).toBe(200);
    expect(briefs.approveBrief).toHaveBeenLastCalledWith(
      expect.objectContaining({ internalOnly: true }),
    );
  });

  it('rejects unauthenticated requests with 401 and invalid UUIDs/payloads with 400', async () => {
    const unauth = buildTestRouter(false);
    expect(
      (await unauth.app.request(`/api/v1/organisations/${ORG_ID}/campaigns/${CAMPAIGN_ID}/brief`))
        .status,
    ).toBe(401);

    const { app } = buildTestRouter(true);
    expect(
      (await app.request(`/api/v1/organisations/${ORG_ID}/briefs?campaignId=bad`)).status,
    ).toBe(400);
    expect(
      (
        await app.request(`/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_ID}/request-changes`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ comment: '   ' }),
        })
      ).status,
    ).toBe(400);
  });
});
