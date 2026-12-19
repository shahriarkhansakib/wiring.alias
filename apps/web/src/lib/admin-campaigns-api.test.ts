import type { CampaignDto, Organisation } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  type ApiRequestError,
  fetchAdminCampaign,
  filterAdminCampaigns,
  listAdminCampaigns,
  parseCampaignStep,
  stepIndexFor,
} from './admin-campaigns-api';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const ORG_B_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const CAMPAIGN_1_ID = '44444444-4444-4444-8444-444444444444';
const CAMPAIGN_2_ID = '55555555-5555-4555-8555-555555555555';
const CAMPAIGN_3_ID = '66666666-6666-4666-8666-666666666666';

function makeOrg(id: string, name: string): Organisation {
  return {
    id,
    name,
    createdByUserId: USER_ID,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function makeCampaign(
  id: string,
  organisationId: string,
  overrides: Partial<CampaignDto> = {},
): CampaignDto {
  return {
    id,
    organisationId,
    number: 1,
    name: 'Winter Campaign',
    stage: 'brief',
    step: 'brief',
    startedAt: '2026-12-10T10:00:00.000Z',
    createdByUserId: USER_ID,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('admin-campaigns-api', () => {
  describe('happy paths', () => {
    it('fetches organisations and campaigns across all clients, sorted newest-first', async () => {
      const orgA = makeOrg(ORG_A_ID, 'Zebra Studio');
      const orgB = makeOrg(ORG_B_ID, 'Alpha Bakery');
      const camp1 = makeCampaign(CAMPAIGN_1_ID, ORG_A_ID, {
        name: 'Older Campaign',
        startedAt: '2026-12-05T10:00:00.000Z',
        createdAt: '2026-12-05T10:00:00.000Z',
      });
      const camp2 = makeCampaign(CAMPAIGN_2_ID, ORG_B_ID, {
        name: 'Newer Campaign',
        stage: 'creatives',
        step: 'creatives',
        startedAt: '2026-12-12T10:00:00.000Z',
        createdAt: '2026-12-12T10:00:00.000Z',
      });

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/organisations?page=1&limit=100') {
          return jsonResponse({
            items: [orgA, orgB],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
          });
        }
        if (url === `/api/v1/organisations/${ORG_A_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [camp1],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        if (url === `/api/v1/organisations/${ORG_B_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [camp2],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const result = await listAdminCampaigns(fetchMock);
      expect(result.organisations.map((org) => org.name)).toEqual(['Alpha Bakery', 'Zebra Studio']);
      expect(result.items.map((item) => item.campaign.id)).toEqual([CAMPAIGN_2_ID, CAMPAIGN_1_ID]);
    });

    it('fetches a single campaign directly when organisationId and campaignId are given', async () => {
      const org = makeOrg(ORG_A_ID, 'Alpha Bakery');
      const campaign = makeCampaign(CAMPAIGN_1_ID, ORG_A_ID, {
        stage: 'plan',
        step: 'budget',
      });

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === `/api/v1/organisations/${ORG_A_ID}`) {
          return jsonResponse({ organisation: org });
        }
        if (url === `/api/v1/organisations/${ORG_A_ID}/campaigns/${CAMPAIGN_1_ID}`) {
          return jsonResponse({ campaign });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const result = await fetchAdminCampaign(
        { organisationId: ORG_A_ID, campaignId: CAMPAIGN_1_ID },
        fetchMock,
      );
      expect(result).toEqual({ organisation: org, campaign });
    });

    it('falls back to scanning campaigns when organisationId is omitted', async () => {
      const org = makeOrg(ORG_B_ID, 'Alpha Bakery');
      const campaign = makeCampaign(CAMPAIGN_2_ID, ORG_B_ID);

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/organisations?page=1&limit=100') {
          return jsonResponse({
            items: [org],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        if (url === `/api/v1/organisations/${ORG_B_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [campaign],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const result = await fetchAdminCampaign({ campaignId: CAMPAIGN_2_ID }, fetchMock);
      expect(result).toEqual({ organisation: org, campaign });
    });

    it('filters by client, stage, and search and parses campaign steps', () => {
      const orgA = makeOrg(ORG_A_ID, 'Alpha Bakery');
      const orgB = makeOrg(ORG_B_ID, 'Beta Roasters');
      const items = [
        {
          organisation: orgA,
          campaign: makeCampaign(CAMPAIGN_1_ID, ORG_A_ID, {
            name: 'Eid Cakes',
            stage: 'brief',
            step: 'brief',
          }),
        },
        {
          organisation: orgB,
          campaign: makeCampaign(CAMPAIGN_2_ID, ORG_B_ID, {
            name: 'Winter Espresso',
            stage: 'creatives',
            step: 'creatives',
          }),
        },
      ];

      expect(
        filterAdminCampaigns(items, { organisationId: ORG_A_ID, step: 'all', search: '' }),
      ).toHaveLength(1);
      expect(
        filterAdminCampaigns(items, { organisationId: 'all', step: 'creatives', search: '' }).map(
          (i) => i.campaign.id,
        ),
      ).toEqual([CAMPAIGN_2_ID]);
      expect(
        filterAdminCampaigns(items, { organisationId: 'all', step: 'all', search: 'roasters' }).map(
          (i) => i.campaign.id,
        ),
      ).toEqual([CAMPAIGN_2_ID]);

      expect(parseCampaignStep('budget')).toBe('budget');
      expect(stepIndexFor('brief')).toBe(0);
      expect(stepIndexFor('live')).toBe(3);
    });
  });

  describe('edge cases', () => {
    it('paginates across multiple pages of organisations and campaigns', async () => {
      const orgA = makeOrg(ORG_A_ID, 'Org A');
      const orgB = makeOrg(ORG_B_ID, 'Org B');
      const camp1 = makeCampaign(CAMPAIGN_1_ID, ORG_A_ID, { number: 1 });
      const camp2 = makeCampaign(CAMPAIGN_2_ID, ORG_A_ID, { number: 2 });
      const camp3 = makeCampaign(CAMPAIGN_3_ID, ORG_B_ID, { number: 1 });

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/organisations?page=1&limit=100') {
          return jsonResponse({
            items: [orgA],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (url === '/api/v1/organisations?page=2&limit=100') {
          return jsonResponse({
            items: [orgB],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (url === `/api/v1/organisations/${ORG_A_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [camp1],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (url === `/api/v1/organisations/${ORG_A_ID}/campaigns?page=2&limit=100`) {
          return jsonResponse({
            items: [camp2],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (url === `/api/v1/organisations/${ORG_B_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [camp3],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const result = await listAdminCampaigns(fetchMock);
      expect(result.organisations).toHaveLength(2);
      expect(result.items).toHaveLength(3);
    });

    it('returns empty items when there are no organisations or no campaigns', async () => {
      const fetchMock = vi.fn(async () =>
        jsonResponse({
          items: [],
          pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
        }),
      );

      const result = await listAdminCampaigns(fetchMock);
      expect(result.organisations).toEqual([]);
      expect(result.items).toEqual([]);
    });

    it('returns null for unknown step values and empty array when combined filters match nothing', () => {
      expect(parseCampaignStep('unknown')).toBeNull();
      expect(parseCampaignStep(null)).toBeNull();

      const org = makeOrg(ORG_A_ID, 'Alpha Bakery');
      const items = [
        { organisation: org, campaign: makeCampaign(CAMPAIGN_1_ID, ORG_A_ID, { step: 'brief' }) },
      ];
      expect(
        filterAdminCampaigns(items, {
          organisationId: ORG_A_ID,
          step: 'live',
          search: '   eid   ',
        }),
      ).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('returns null for invalid UUIDs without calling fetch', async () => {
      const fetchMock = vi.fn();
      expect(await fetchAdminCampaign({ campaignId: 'not-a-uuid' }, fetchMock)).toBeNull();
      expect(
        await fetchAdminCampaign(
          { organisationId: 'bad-org', campaignId: CAMPAIGN_1_ID },
          fetchMock,
        ),
      ).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns null when the API returns 404', async () => {
      const fetchMock = vi.fn(async () => jsonResponse({ error: { code: 'not_found' } }, 404));
      const result = await fetchAdminCampaign(
        { organisationId: ORG_A_ID, campaignId: CAMPAIGN_1_ID },
        fetchMock,
      );
      expect(result).toBeNull();
    });

    it('throws ApiRequestError on HTTP 500 responses', async () => {
      const fetchMock = vi.fn(async () => jsonResponse({ error: { code: 'internal' } }, 500));
      await expect(listAdminCampaigns(fetchMock)).rejects.toMatchObject({
        name: 'ApiRequestError',
        status: 500,
      } satisfies Partial<ApiRequestError>);
    });

    it('throws when the response payload fails contract validation', async () => {
      const fetchMock = vi.fn(async () => jsonResponse({ unexpected: true }, 200));
      await expect(listAdminCampaigns(fetchMock)).rejects.toThrow();
    });
  });
});
