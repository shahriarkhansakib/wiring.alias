import { describe, expect, it, vi } from 'vitest';
import {
  answeredChangeRequestForVersion,
  approveBrief,
  BriefsApiError,
  fetchBriefById,
  fetchBriefReviewContext,
  fetchBriefVersions,
  fetchLatestBrief,
  generateCampaignBrief,
  isBriefInternallyApproved,
  latestBriefVersion,
  missingRequiredBriefFactsFromError,
  orderBriefVersionsNewestFirst,
  requestBriefChanges,
} from './briefs-api';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const ORG_ID_2 = '22222222-2222-4222-8222-222222222222';
const CAMP_ID = '33333333-3333-4333-8333-333333333333';
const BRIEF_V1_ID = '44444444-4444-4444-8444-444444444444';
const BRIEF_V2_ID = '55555555-5555-4555-8555-555555555555';
const USER_ID = '66666666-6666-4666-8666-666666666666';
const CONV_ID = '77777777-7777-4777-8777-777777777777';
const NOW = '2026-12-20T12:00:00.000Z';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeBrief(overrides: Record<string, unknown> = {}) {
  return {
    id: BRIEF_V1_ID,
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: 'staff_review' as const,
    businessName: 'Kanchan Bake House',
    offer: 'Custom cakes baked fresh to order',
    goal: 'Drive 40 Eid pre-order inbox inquiries per week',
    audience: {
      areas: ['Dhanmondi', 'Lalmatia'],
      ageRange: { min: 22, max: 45 },
      interests: ['Bakery', 'Celebration'],
    },
    budget: 3_000_000,
    durationDays: 14,
    keyMessage: 'Order custom cakes via Inbox',
    tone: 'Warm and festive',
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

describe('briefs-api', () => {
  it('lists brief versions, loads latest brief, and orders versions newest-first', async () => {
    const v1 = makeBrief({
      id: BRIEF_V1_ID,
      version: 1,
      status: 'changes_requested',
      staffApprovedAt: NOW,
      clientDecision: 'changes_requested',
      clientDecidedAt: NOW,
      clientComment: 'Add Eid cookie boxes',
    });
    const v2 = makeBrief({ id: BRIEF_V2_ID, version: 2, status: 'staff_review' });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ items: [v1, v2], total: 2 }))
      .mockResolvedValueOnce(jsonResponse({ brief: v2 }))
      .mockResolvedValueOnce(jsonResponse({ brief: null }));

    const listed = await fetchBriefVersions(ORG_ID, CAMP_ID, fetchMock);
    expect(listed.total).toBe(2);
    expect(orderBriefVersionsNewestFirst(listed.items).map((b) => b.version)).toEqual([2, 1]);
    expect(latestBriefVersion(listed.items)?.id).toBe(BRIEF_V2_ID);
    expect(answeredChangeRequestForVersion(listed.items, v2)).toBe('Add Eid cookie boxes');
    expect(answeredChangeRequestForVersion(listed.items, v1)).toBeNull();
    expect(isBriefInternallyApproved(v1)).toBe(true);
    expect(isBriefInternallyApproved(v2)).toBe(false);

    const latest = await fetchLatestBrief(ORG_ID, CAMP_ID, fetchMock);
    expect(latest?.id).toBe(BRIEF_V2_ID);

    const emptyLatest = await fetchLatestBrief(ORG_ID, CAMP_ID, fetchMock);
    expect(emptyLatest).toBeNull();
  });

  it('generates brief, runs internal/send-to-client approvals, and requests changes with comment', async () => {
    const v1 = makeBrief({ status: 'staff_review' });
    const v1Internal = makeBrief({ status: 'staff_review', staffApprovedAt: NOW });
    const v1Client = makeBrief({ status: 'client_review', staffApprovedAt: NOW });
    const v1Changed = makeBrief({
      status: 'changes_requested',
      staffApprovedAt: NOW,
      clientDecision: 'changes_requested',
      clientComment: 'Lower minimum age',
    });
    const v2 = makeBrief({ id: BRIEF_V2_ID, version: 2, status: 'staff_review' });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ brief: v1 }, 201))
      .mockResolvedValueOnce(jsonResponse({ brief: v1Internal }))
      .mockResolvedValueOnce(jsonResponse({ brief: v1Client }))
      .mockResolvedValueOnce(jsonResponse({ brief: v1Changed, nextVersion: v2 }))
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'CONFLICT', message: 'Invalid status' } }, 409),
      );

    const created = await generateCampaignBrief(ORG_ID, CAMP_ID, fetchMock);
    expect(created.version).toBe(1);

    const internal = await approveBrief(ORG_ID, BRIEF_V1_ID, { internalOnly: true }, fetchMock);
    expect(internal.staffApprovedAt).toBe(NOW);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_V1_ID}/approve`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ internalOnly: true }),
      }),
    );

    const sent = await approveBrief(ORG_ID, BRIEF_V1_ID, {}, fetchMock);
    expect(sent.status).toBe('client_review');

    const requested = await requestBriefChanges(
      ORG_ID,
      BRIEF_V1_ID,
      { comment: '  Lower minimum age  ' },
      fetchMock,
    );
    expect(requested.nextVersion.version).toBe(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      `/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_V1_ID}/request-changes`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ comment: 'Lower minimum age' }),
      }),
    );

    await expect(approveBrief(ORG_ID, BRIEF_V1_ID, {}, fetchMock)).rejects.toEqual(
      expect.objectContaining({
        name: 'BriefsApiError',
        status: 409,
        code: 'CONFLICT',
      }),
    );
  });

  it('rejects blank change-request comments locally and returns null for non-UUID brief lookup', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(
      requestBriefChanges(ORG_ID, BRIEF_V1_ID, { comment: '   ' }, fetchMock),
    ).rejects.toThrow();
    expect(await fetchBriefById(ORG_ID, 'brief-shapla-1-v1', fetchMock)).toBeNull();
    expect(await fetchBriefReviewContext({ briefId: 'not-a-uuid' }, fetchMock)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resolves review context across organisations when ?organisation is omitted', async () => {
    const org1 = {
      id: ORG_ID,
      name: 'Org One',
      createdByUserId: USER_ID,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const org2 = {
      id: ORG_ID_2,
      name: 'Org Two',
      createdByUserId: USER_ID,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const brief = makeBrief({ organisationId: ORG_ID_2, id: BRIEF_V2_ID, version: 2 });
    const campaign = {
      id: CAMP_ID,
      organisationId: ORG_ID_2,
      number: 1,
      name: 'Eid Launch',
      stage: 'brief',
      step: 'brief',
      startedAt: NOW,
      createdByUserId: USER_ID,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const target = String(url);
      if (target.startsWith('/api/v1/organisations?')) {
        return jsonResponse({
          items: [org1, org2],
          pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
        });
      }
      if (target === `/api/v1/organisations/${ORG_ID}/briefs/${BRIEF_V2_ID}`) {
        return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
      }
      if (target === `/api/v1/organisations/${ORG_ID_2}/briefs/${BRIEF_V2_ID}`) {
        return jsonResponse({ brief });
      }
      if (target === `/api/v1/organisations/${ORG_ID_2}/briefs?campaignId=${CAMP_ID}`) {
        return jsonResponse({ items: [brief], total: 1 });
      }
      if (target === `/api/v1/organisations/${ORG_ID_2}`) {
        return jsonResponse({ organisation: org2 });
      }
      if (target === `/api/v1/organisations/${ORG_ID_2}/campaigns/${CAMP_ID}`) {
        return jsonResponse({ campaign });
      }
      if (target === `/api/v1/organisations/${ORG_ID_2}/conversations`) {
        return jsonResponse({
          items: [
            {
              id: CONV_ID,
              organisationId: ORG_ID_2,
              channel: 'website',
              state: 'ai_handling',
              handlerUserId: null,
              lastMessageAt: NOW,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
        });
      }
      return jsonResponse({ error: { code: 'INTERNAL', message: 'Unexpected URL' } }, 500);
    });

    const ctx = await fetchBriefReviewContext({ briefId: BRIEF_V2_ID }, fetchMock);
    expect(ctx?.organisation.id).toBe(ORG_ID_2);
    expect(ctx?.brief.id).toBe(BRIEF_V2_ID);
    expect(ctx?.versions).toHaveLength(1);
    expect(ctx?.campaign?.name).toBe('Eid Launch');
    expect(ctx?.primaryConversationId).toBe(CONV_ID);
  });

  it('propagates BriefsApiError when brief endpoints fail with 500', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'INTERNAL', message: 'DB down' } }, 500),
      );

    await expect(fetchBriefById(ORG_ID, BRIEF_V1_ID, fetchMock)).rejects.toBeInstanceOf(
      BriefsApiError,
    );
  });

  it('extracts missing required facts from 409 BriefsApiError details', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'CONFLICT',
            message: 'Required client facts are missing before generating a brief.',
            details: [
              { path: 'offer', code: 'MISSING_REQUIRED_FACT', message: 'Offer is required.' },
              { path: 'budget', code: 'MISSING_REQUIRED_FACT', message: 'Budget is required.' },
            ],
            requestId: 'req-1',
          },
        },
        409,
      ),
    );

    try {
      await generateCampaignBrief(ORG_ID, CAMP_ID, fetchMock);
      expect.unreachable('Expected BriefsApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(BriefsApiError);
      expect(missingRequiredBriefFactsFromError(error as BriefsApiError)).toEqual([
        'offer',
        'budget',
      ]);
    }
  });
});
