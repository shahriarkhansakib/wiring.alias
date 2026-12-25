import { RESULTS_CHANGED_BY_OTHERS, RESULTS_PERIOD_OVERLAPS } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  connectMetaApi,
  deleteCampaignResultsApi,
  endCampaign,
  getAnalyticsOverviewApi,
  getMetaConnectionApi,
  getPublishedCampaignApi,
  getPublishingQueue,
  listPublishedPostsApi,
  PublishingApiError,
  pauseCampaign,
  publishCampaignApi,
  resumeCampaign,
  updateCampaignResultsApi,
} from './publishing-api';

const ORG_ID = '01900000-0000-7000-8000-000000000001';

const CAMPAIGN_ID = '01900000-0000-7000-8000-000000000002';
const RESULT_ID = '01900000-0000-7000-8000-000000000003';
const resultsInput = {
  periodFrom: '2026-12-01T00:00:00.000Z',
  periodTo: '2026-12-14T00:00:00.000Z',
  spendPoisha: 100,
  impressions: 10,
  clicks: 1,
  messages: 1,
  expectedUpdatedAt: '2026-12-20T00:00:00.000Z',
};
const resultUrl = `/api/v1/organisations/${ORG_ID}/campaigns/${CAMPAIGN_ID}/results/${RESULT_ID}`;

describe('publishing API client', () => {
  describe('happy paths', () => {
    it('fetches Meta connection and analytics overview', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              organisationId: ORG_ID,
              status: 'not_connected',
              adAccountName: null,
              adAccountId: null,
              pageName: null,
              connectedByUserId: null,
              connectedAt: null,
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              totalPosts: 2,
              impressions: 2000,
              reach: 1500,
              likes: 100,
              comments: 15,
              shares: 10,
              clicks: 25,
              engagementRate: 10,
            }),
            { status: 200 },
          ),
        );

      const meta = await getMetaConnectionApi(ORG_ID, fetchMock);
      expect(meta.status).toBe('not_connected');

      const overview = await getAnalyticsOverviewApi(ORG_ID, 'all', fetchMock);
      expect(overview.totalPosts).toBe(2);
      expect(overview.engagementRate).toBe(10);
    });

    it('connects Meta via POST with JSON body', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            organisationId: ORG_ID,
            status: 'connected',
            adAccountName: 'Shapla Ads',
            adAccountId: 'act_1',
            pageName: 'Shapla Page',
            connectedByUserId: ORG_ID,
            connectedAt: '2026-04-01T10:00:00.000Z',
          }),
          { status: 200 },
        ),
      );

      const result = await connectMetaApi(
        ORG_ID,
        { adAccountName: 'Shapla Ads', adAccountId: 'act_1', pageName: 'Shapla Page' },
        fetchMock,
      );
      expect(result.status).toBe('connected');
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/organisations/${ORG_ID}/meta-connection/connect`,
        expect.objectContaining({ method: 'POST', credentials: 'same-origin' }),
      );
    });

    it('publishes a campaign without sending budgetPoisha in the request', async () => {
      const campId = '01900000-0000-7000-8000-000000000002';
      const setId = '01900000-0000-7000-8000-000000000003';
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '01900000-0000-7000-8000-000000000004',
            organisationId: ORG_ID,
            campaignId: campId,
            creativeSetId: setId,
            name: 'Eid Launch',
            status: 'live',
            budgetPoisha: 3000000,
            publishedByUserId: ORG_ID,
            publishedAt: '2026-04-01T10:00:00.000Z',
          }),
          { status: 201 },
        ),
      );

      const published = await publishCampaignApi(
        ORG_ID,
        campId,
        { creativeSetId: setId, name: 'Eid Launch' },
        fetchMock,
      );
      expect(published.budgetPoisha).toBe(3000000);
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/organisations/${ORG_ID}/campaigns/${campId}/publish`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ creativeSetId: setId, name: 'Eid Launch' }),
        }),
      );
    });

    it('pauses, resumes, ends a campaign and fetches paginated publishing queue', async () => {
      const campId = '01900000-0000-7000-8000-000000000002';
      const setId = '01900000-0000-7000-8000-000000000003';
      const base = {
        id: '01900000-0000-7000-8000-000000000004',
        organisationId: ORG_ID,
        campaignId: campId,
        creativeSetId: setId,
        name: 'Eid Launch',
        budgetPoisha: 3000000,
        publishedByUserId: ORG_ID,
        publishedAt: '2026-04-01T10:00:00.000Z',
      };
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ ...base, status: 'paused' }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ ...base, status: 'live' }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ ...base, status: 'ended' }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              items: [],
              pagination: { page: 2, limit: 10, total: 0, totalPages: 0 },
            }),
            { status: 200 },
          ),
        );

      expect((await pauseCampaign(ORG_ID, campId, fetchMock)).status).toBe('paused');
      expect((await resumeCampaign(ORG_ID, campId, fetchMock)).status).toBe('live');
      expect((await endCampaign(ORG_ID, campId, fetchMock)).status).toBe('ended');
      const queue = await getPublishingQueue({ page: 2, limit: 10 }, fetchMock);
      expect(queue).toEqual({
        items: [],
        pagination: { page: 2, limit: 10, total: 0, totalPages: 0 },
      });
      expect(fetchMock).toHaveBeenNthCalledWith(
        4,
        '/api/v1/publishing-queue?page=2&limit=10',
        expect.objectContaining({ credentials: 'same-origin' }),
      );
    });

    it('deletes with DELETE on the result', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ deleted: true })));
      await deleteCampaignResultsApi(ORG_ID, CAMPAIGN_ID, RESULT_ID, fetchMock);
      expect(fetchMock).toHaveBeenCalledWith(
        resultUrl,
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
  });

  describe('edge cases', () => {
    it('returns an empty list when no posts exist', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ items: [] }), { status: 200 }));
      const items = await listPublishedPostsApi(ORG_ID, fetchMock);
      expect(items).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('keeps the reason of a refused change, so the form can explain it', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'CONFLICT',
              message: 'Overlap',
              details: [{ path: 'periodFrom', message: 'Overlap', code: RESULTS_PERIOD_OVERLAPS }],
              requestId: 'test',
            },
          }),
          { status: 409 },
        ),
      );
      const error = await updateCampaignResultsApi(
        ORG_ID,
        CAMPAIGN_ID,
        RESULT_ID,
        resultsInput,
        fetchMock,
      ).catch((caught: PublishingApiError) => caught);
      expect(fetchMock).toHaveBeenCalledWith(resultUrl, expect.objectContaining({ method: 'PUT' }));
      expect(error).toBeInstanceOf(PublishingApiError);
      const refused = error as PublishingApiError;
      expect(refused.hasDetail(RESULTS_PERIOD_OVERLAPS)).toBe(true);
      expect(refused.hasDetail(RESULTS_CHANGED_BY_OTHERS)).toBe(false);
    });

    it('throws PublishingApiError with status and code on HTTP errors', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'CONFLICT', message: 'Already published' } }),
          {
            status: 409,
          },
        ),
      );
      await expect(listPublishedPostsApi(ORG_ID, fetchMock)).rejects.toMatchObject({
        name: 'PublishingApiError',
        status: 409,
        code: 'CONFLICT',
        message: 'Already published',
      } satisfies Partial<PublishingApiError>);

      const forbiddenMock = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Staff only' } }), {
          status: 403,
        }),
      );
      await expect(
        endCampaign(ORG_ID, '01900000-0000-7000-8000-000000000002', forbiddenMock),
      ).rejects.toMatchObject({
        name: 'PublishingApiError',
        status: 403,
        code: 'FORBIDDEN',
      } satisfies Partial<PublishingApiError>);
    });

    it('returns null on 404 and throws on server error in getPublishedCampaignApi', async () => {
      const campId = '01900000-0000-7000-8000-000000000002';
      const notFoundMock = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Missing' } }), {
          status: 404,
        }),
      );
      expect(await getPublishedCampaignApi(ORG_ID, campId, notFoundMock)).toBeNull();

      const okMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '01900000-0000-7000-8000-000000000010',
            organisationId: ORG_ID,
            campaignId: campId,
            creativeSetId: '01900000-0000-7000-8000-000000000011',
            name: 'Launch',
            status: 'live',
            budgetPoisha: 50000,
            publishedByUserId: '01900000-0000-7000-8000-000000000012',
            publishedAt: '2026-04-01T10:00:00.000Z',
          }),
          { status: 200 },
        ),
      );
      const published = await getPublishedCampaignApi(ORG_ID, campId, okMock);
      expect(published?.status).toBe('live');

      const errMock = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Boom' } }), {
          status: 500,
        }),
      );
      await expect(getPublishedCampaignApi(ORG_ID, campId, errMock)).rejects.toMatchObject({
        name: 'PublishingApiError',
        status: 500,
      } satisfies Partial<PublishingApiError>);
    });
  });
});
