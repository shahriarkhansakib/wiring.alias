import { describe, expect, it, vi } from 'vitest';
import {
  answeredPlanChangeRequestForVersion,
  approvePlan,
  fetchLatestPlan,
  fetchPlanById,
  fetchPlannerQueue,
  fetchPlanVersions,
  generateCampaignPlan,
  isPlanInternallyApproved,
  latestPlanVersion,
  orderPlanVersionsNewestFirst,
  PlansApiError,
  requestPlanChanges,
} from './plans-api';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const CAMP_ID = '33333333-3333-4333-8333-333333333333';
const BRIEF_ID = '44444444-4444-4444-8444-444444444444';
const PLAN_V1_ID = '55555555-5555-4555-8555-555555555555';
const PLAN_V2_ID = '66666666-6666-4666-8666-666666666666';
const USER_ID = '77777777-7777-4777-8777-777777777777';
const NOW = '2026-12-22T10:00:00.000Z';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makePlan(overrides: Record<string, unknown> = {}) {
  return {
    id: PLAN_V1_ID,
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: 'staff_review' as const,
    totalPoisha: 3_000_000,
    durationDays: 14,
    allocations: [
      { placement: 'facebook_feed' as const, amount: 1_500_000 },
      { placement: 'instagram_feed' as const, amount: 900_000 },
      { placement: 'stories' as const, amount: 600_000 },
    ],
    expectedResults: { messages: { low: 150, high: 250 } },
    researchSummary: {
      points: ['Evening peak in Dhanmondi.'],
      competitorNotes: ['Local competitors hide pricing.'],
      assumptions: ['DM ordering workflow.'],
    },
    createdByUserId: USER_ID,
    staffApprovedByUserId: null,
    staffApprovedAt: null,
    clientDecision: null,
    clientDecidedByUserId: null,
    clientDecidedAt: null,
    clientComment: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('plans-api', () => {
  it('lists plan versions, reads latest/by-id plans, and orders versions newest-first', async () => {
    const v1 = makePlan({
      id: PLAN_V1_ID,
      version: 1,
      status: 'changes_requested',
      staffApprovedAt: NOW,
      clientDecision: 'changes_requested',
      clientDecidedAt: NOW,
      clientComment: 'Focus more on Stories.',
    });
    const v2 = makePlan({ id: PLAN_V2_ID, version: 2, status: 'staff_review' });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ items: [v1, v2], total: 2 }))
      .mockResolvedValueOnce(jsonResponse({ plan: v2 }))
      .mockResolvedValueOnce(jsonResponse({ plan: null }))
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'NOT_FOUND', message: 'Missing' } }, 404),
      );

    const listed = await fetchPlanVersions(ORG_ID, CAMP_ID, fetchMock);
    expect(listed.total).toBe(2);
    expect(orderPlanVersionsNewestFirst(listed.items).map((p) => p.version)).toEqual([2, 1]);
    expect(latestPlanVersion(listed.items)?.id).toBe(PLAN_V2_ID);
    expect(answeredPlanChangeRequestForVersion(listed.items, v2)).toBe('Focus more on Stories.');
    expect(answeredPlanChangeRequestForVersion(listed.items, v1)).toBeNull();
    expect(isPlanInternallyApproved(v1)).toBe(true);
    expect(isPlanInternallyApproved(v2)).toBe(false);

    expect((await fetchLatestPlan(ORG_ID, CAMP_ID, fetchMock))?.id).toBe(PLAN_V2_ID);
    expect(await fetchLatestPlan(ORG_ID, CAMP_ID, fetchMock)).toBeNull();
    expect(await fetchPlanById(ORG_ID, PLAN_V2_ID, fetchMock)).toBeNull();
    expect(await fetchPlanById(ORG_ID, 'not-a-uuid', fetchMock)).toBeNull();
  });

  it('generates plan, runs internal/send-to-client approvals, and loads paginated planner queue', async () => {
    const v1 = makePlan();
    const v1Internal = makePlan({ staffApprovedAt: NOW });
    const v1Client = makePlan({ status: 'client_review', staffApprovedAt: NOW });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ plan: v1 }, 201))
      .mockResolvedValueOnce(jsonResponse({ plan: v1Internal }))
      .mockResolvedValueOnce(jsonResponse({ plan: v1Client }))
      .mockResolvedValueOnce(
        jsonResponse({
          items: [
            {
              organisation: { id: ORG_ID, name: 'Kanchan Bake House' },
              campaign: {
                id: CAMP_ID,
                number: 1,
                name: 'Eid Cakes',
                stage: 'plan',
                startedAt: NOW,
              },
              brief: { id: BRIEF_ID, version: 1, durationDays: 14, budget: 3_000_000 },
              plan: v1Client,
            },
          ],
          pagination: { page: 2, limit: 10, total: 11, totalPages: 2 },
        }),
      );

    expect((await generateCampaignPlan(ORG_ID, CAMP_ID, fetchMock)).version).toBe(1);
    expect(
      (await approvePlan(ORG_ID, PLAN_V1_ID, { internalOnly: true }, fetchMock)).staffApprovedAt,
    ).toBe(NOW);
    expect((await approvePlan(ORG_ID, PLAN_V1_ID, {}, fetchMock)).status).toBe('client_review');

    const queue = await fetchPlannerQueue({ page: 2, limit: 10 }, fetchMock);
    expect(queue.pagination).toEqual({ page: 2, limit: 10, total: 11, totalPages: 2 });
    expect(queue.items[0]?.organisation.name).toBe('Kanchan Bake House');
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/planner-queue?page=2&limit=10',
      expect.any(Object),
    );
  });

  it('surfaces 400, 404, and 409 API error envelopes as PlansApiError', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'CONFLICT', message: 'Brief is not approved' } }, 409),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'NOT_FOUND', message: 'Campaign not found' } }, 404),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'VALIDATION_ERROR', message: 'Invalid page' } }, 400),
      );

    await expect(generateCampaignPlan(ORG_ID, CAMP_ID, fetchMock)).rejects.toMatchObject({
      name: 'PlansApiError',
      status: 409,
      code: 'CONFLICT',
      message: 'Brief is not approved',
    });
    await expect(fetchLatestPlan(ORG_ID, CAMP_ID, fetchMock)).rejects.toBeInstanceOf(PlansApiError);
    await expect(fetchPlannerQueue({ page: 1, limit: 20 }, fetchMock)).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('requests changes with trimmed comment, blocks blank comment locally, and surfaces 400/409 errors', async () => {
    const changed = makePlan({
      status: 'changes_requested',
      staffApprovedAt: NOW,
      clientDecision: 'changes_requested',
      clientDecidedAt: NOW,
      clientComment: 'Add Stories allocation',
    });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ plan: changed }))
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'CONFLICT', message: 'Already approved' } }, 409),
      );

    await expect(
      requestPlanChanges(ORG_ID, PLAN_V1_ID, { comment: '   ' }, fetchMock),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();

    const res = await requestPlanChanges(
      ORG_ID,
      PLAN_V1_ID,
      { comment: '  Add Stories allocation  ' },
      fetchMock,
    );
    expect(res.plan.status).toBe('changes_requested');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/v1/organisations/${ORG_ID}/plans/${PLAN_V1_ID}/request-changes`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ comment: 'Add Stories allocation' }),
      }),
    );

    await expect(
      requestPlanChanges(ORG_ID, PLAN_V1_ID, { comment: 'Update' }, fetchMock),
    ).rejects.toMatchObject({ name: 'PlansApiError', status: 409, message: 'Already approved' });
  });
});
