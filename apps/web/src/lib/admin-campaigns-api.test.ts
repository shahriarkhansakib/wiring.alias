import type { CampaignDto, Organisation } from '@alias/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiRequestError,
  adminCampaignHref,
  fetchAdminCampaign,
  filterAdminCampaigns,
  isApiUuid,
  listAdminCampaigns,
  parseCampaignStep,
  stepIndexFor,
} from './admin-campaigns-api';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const ORG_B_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CAMP_1_ID = '33333333-3333-4333-8333-333333333333';
const CAMP_2_ID = '44444444-4444-4444-8444-444444444444';
const CAMP_3_ID = '55555555-5555-4555-8555-555555555555';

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
  name: string,
  overrides: Partial<CampaignDto> = {},
): CampaignDto {
  return {
    id,
    organisationId,
    number: 1,
    name,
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
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('happy paths', () => {
    it('lists campaigns across all organisations sorted newest first and builds workspace links', async () => {
      const orgA = makeOrg(ORG_A_ID, 'Alpha Foods');
      const orgB = makeOrg(ORG_B_ID, 'Beta Crafts');
      const campA1 = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Alpha Launch', {
        startedAt: '2026-12-01T10:00:00.000Z',
      });
      const campB1 = makeCampaign(CAMP_2_ID, ORG_B_ID, 'Beta Eid Drop', {
        stage: 'creatives',
        step: 'creatives',
        startedAt: '2026-12-12T10:00:00.000Z',
      });

      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        const href = String(url);
        if (href.startsWith('/api/v1/organisations?')) {
          return jsonResponse({
            items: [orgB, orgA],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
          });
        }
        if (href.startsWith(`/api/v1/organisations/${ORG_A_ID}/campaigns?`)) {
          return jsonResponse({
            items: [campA1],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        if (href.startsWith(`/api/v1/organisations/${ORG_B_ID}/campaigns?`)) {
          return jsonResponse({
            items: [campB1],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          });
        }
        return jsonResponse({ error: { message: 'Not found' } }, 404);
      });

      const result = await listAdminCampaigns(fetchMock);
      expect(result.organisations.map((o) => o.name)).toEqual(['Alpha Foods', 'Beta Crafts']);
      expect(result.items.map((item) => item.campaign.id)).toEqual([CAMP_2_ID, CAMP_1_ID]);

      expect(adminCampaignHref({ organisationId: ORG_B_ID, campaignId: CAMP_2_ID })).toBe(
        `/admin/campaign?organisation=${ORG_B_ID}&campaign=${CAMP_2_ID}`,
      );
      expect(
        adminCampaignHref({ organisationId: ORG_B_ID, campaignId: CAMP_2_ID, step: 'creatives' }),
      ).toBe(`/admin/campaign?organisation=${ORG_B_ID}&campaign=${CAMP_2_ID}&step=creatives`);
    });

    it('fetches a single campaign with organisationId or by scanning organisations', async () => {
      const orgB = makeOrg(ORG_B_ID, 'Beta Crafts');
      const campB = makeCampaign(CAMP_2_ID, ORG_B_ID, 'Beta Winter');

      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        const href = String(url);
        if (href.startsWith('/api/v1/organisations?')) {
          return jsonResponse({
            items: [makeOrg(ORG_A_ID, 'Alpha Foods'), orgB],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
          });
        }
        if (href === `/api/v1/organisations/${ORG_B_ID}`) {
          return jsonResponse({ organisation: orgB });
        }
        if (href === `/api/v1/organisations/${ORG_B_ID}/campaigns/${CAMP_2_ID}`) {
          return jsonResponse({ campaign: campB });
        }
        return jsonResponse({ error: { message: 'Not found' } }, 404);
      });

      const direct = await fetchAdminCampaign(
        { organisationId: ORG_B_ID, campaignId: CAMP_2_ID },
        fetchMock,
      );
      expect(direct?.organisation.name).toBe('Beta Crafts');
      expect(direct?.campaign.name).toBe('Beta Winter');

      const scanned = await fetchAdminCampaign({ campaignId: CAMP_2_ID }, fetchMock);
      expect(scanned?.organisation.id).toBe(ORG_B_ID);
      expect(scanned?.campaign.id).toBe(CAMP_2_ID);
    });
  });

  describe('edge cases', () => {
    it('collects multi-page organisations and campaigns and returns empty list when none exist', async () => {
      const orgA = makeOrg(ORG_A_ID, 'Alpha Foods');
      const orgB = makeOrg(ORG_B_ID, 'Beta Crafts');
      const camp1 = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Run 1', {
        number: 1,
        startedAt: '2026-12-01T10:00:00.000Z',
      });
      const camp2 = makeCampaign(CAMP_2_ID, ORG_A_ID, 'Run 2', {
        number: 2,
        startedAt: '2026-12-02T10:00:00.000Z',
      });

      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        const href = String(url);
        if (href === '/api/v1/organisations?page=1&limit=100') {
          return jsonResponse({
            items: [orgA],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (href === '/api/v1/organisations?page=2&limit=100') {
          return jsonResponse({
            items: [orgB],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (href === `/api/v1/organisations/${ORG_A_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [camp1],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (href === `/api/v1/organisations/${ORG_A_ID}/campaigns?page=2&limit=100`) {
          return jsonResponse({
            items: [camp2],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          });
        }
        if (href === `/api/v1/organisations/${ORG_B_ID}/campaigns?page=1&limit=100`) {
          return jsonResponse({
            items: [],
            pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
          });
        }
        return jsonResponse({ error: { message: 'Not found' } }, 404);
      });

      const result = await listAdminCampaigns(fetchMock);
      expect(result.organisations).toHaveLength(2);
      expect(result.items.map((item) => item.campaign.id)).toEqual([CAMP_2_ID, CAMP_1_ID]);

      const emptyMock = vi.fn<typeof fetch>(async () =>
        jsonResponse({
          items: [],
          pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
        }),
      );
      expect(await listAdminCampaigns(emptyMock)).toEqual({ organisations: [], items: [] });
    });

    it('filters by organisation, step, and case-insensitive campaign or client name', () => {
      const orgA = makeOrg(ORG_A_ID, 'Kanchan Bake House');
      const orgB = makeOrg(ORG_B_ID, 'Shapla Weaves');
      const items = [
        {
          organisation: orgA,
          campaign: makeCampaign(CAMP_1_ID, ORG_A_ID, 'Eid Cookie Launch', {
            stage: 'brief',
            step: 'brief',
          }),
        },
        {
          organisation: orgB,
          campaign: makeCampaign(CAMP_2_ID, ORG_B_ID, 'Jamdani Festive', {
            stage: 'creatives',
            step: 'creatives',
          }),
        },
        {
          organisation: orgA,
          campaign: makeCampaign(CAMP_3_ID, ORG_A_ID, 'Birthday Cake Promo', {
            stage: 'live',
            step: 'live',
          }),
        },
      ];

      expect(
        filterAdminCampaigns(items, { organisationId: ORG_A_ID, step: 'all', search: '' }),
      ).toHaveLength(2);
      expect(
        filterAdminCampaigns(items, { organisationId: 'all', step: 'creatives', search: '' }),
      ).toHaveLength(1);
      expect(
        filterAdminCampaigns(items, { organisationId: 'all', step: 'all', search: '  shapla ' }),
      ).toHaveLength(1);
      expect(
        filterAdminCampaigns(items, {
          organisationId: ORG_A_ID,
          step: 'creatives',
          search: '',
        }),
      ).toHaveLength(0);

      expect(isApiUuid(ORG_A_ID)).toBe(true);
      expect(isApiUuid('org-kanchan-bake-house')).toBe(false);
      expect(parseCampaignStep('plan')).toBe('budget');
      expect(stepIndexFor('creatives')).toBe(2);
    });
  });

  describe('error cases', () => {
    it('returns null for non-UUID or 404 campaign lookups and throws ApiRequestError on 500', async () => {
      const notFoundMock = vi.fn<typeof fetch>(async () =>
        jsonResponse({ error: { message: 'Not found' } }, 404),
      );
      expect(await fetchAdminCampaign({ campaignId: 'not-a-uuid' }, notFoundMock)).toBeNull();
      expect(notFoundMock).not.toHaveBeenCalled();

      expect(
        await fetchAdminCampaign({ organisationId: ORG_A_ID, campaignId: CAMP_1_ID }, notFoundMock),
      ).toBeNull();

      const serverErrorMock = vi.fn<typeof fetch>(async () =>
        jsonResponse({ error: { message: 'Database unavailable' } }, 500),
      );
      await expect(listAdminCampaigns(serverErrorMock)).rejects.toThrow(ApiRequestError);
      await expect(
        fetchAdminCampaign({ organisationId: ORG_A_ID, campaignId: CAMP_1_ID }, serverErrorMock),
      ).rejects.toThrow(ApiRequestError);
    });
  });
});
