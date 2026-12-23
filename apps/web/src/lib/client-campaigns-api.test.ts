// @vitest-environment happy-dom
import type { CampaignDto, Organisation } from '@alias/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiRequestError,
  CLIENT_SELECTED_ORG_KEY,
  createClientCampaign,
  createClientOrganisation,
  fetchClientCampaign,
  fetchClientCampaigns,
  fetchClientOrganisations,
  filterClientCampaigns,
  isApiUuid,
  parseCampaignStep,
  readSelectedOrganisationId,
  stepIndexFor,
  writeSelectedOrganisationId,
} from './client-campaigns-api';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const ORG_B_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CAMP_1_ID = '33333333-3333-4333-8333-333333333333';
const CAMP_2_ID = '44444444-4444-4444-8444-444444444444';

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

describe('client-campaigns-api', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  describe('happy paths', () => {
    it('fetches paginated organisations sorted alphabetically and creates one', async () => {
      const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
        const href = String(url);
        if (init?.method === 'POST' && href === '/api/v1/organisations') {
          return jsonResponse({ organisation: makeOrg(ORG_A_ID, 'Kanchan Bake House') }, 201);
        }
        if (href.includes('page=1')) {
          return jsonResponse({
            items: [makeOrg(ORG_B_ID, 'Zebra Bakery')],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          });
        }
        return jsonResponse({
          items: [makeOrg(ORG_A_ID, 'Alpha Catering')],
          pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
        });
      });

      const orgs = await fetchClientOrganisations(fetchMock);
      expect(orgs.map((o) => o.name)).toEqual(['Alpha Catering', 'Zebra Bakery']);

      const created = await createClientOrganisation({ name: 'Kanchan Bake House' }, fetchMock);
      expect(created.id).toBe(ORG_A_ID);
    });

    it('lists campaigns newest first, creates a campaign, and fetches one by id', async () => {
      const older = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Older run', {
        number: 1,
        startedAt: '2026-12-01T10:00:00.000Z',
      });
      const newer = makeCampaign(CAMP_2_ID, ORG_A_ID, 'Eid cookie boxes', {
        number: 2,
        stage: 'plan',
        step: 'budget',
        startedAt: '2026-12-12T10:00:00.000Z',
      });

      const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
        const href = String(url);
        if (init?.method === 'POST' && href === `/api/v1/organisations/${ORG_A_ID}/campaigns`) {
          return jsonResponse({ campaign: newer }, 201);
        }
        if (href.startsWith(`/api/v1/organisations/${ORG_A_ID}/campaigns?`)) {
          return jsonResponse({
            items: [older, newer],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
          });
        }
        if (href === `/api/v1/organisations/${ORG_A_ID}`) {
          return jsonResponse({ organisation: makeOrg(ORG_A_ID, 'Kanchan Bake House') });
        }
        if (href === `/api/v1/organisations/${ORG_A_ID}/campaigns/${CAMP_2_ID}`) {
          return jsonResponse({ campaign: newer });
        }
        return jsonResponse({ error: { message: 'Not found' } }, 404);
      });

      const list = await fetchClientCampaigns(ORG_A_ID, fetchMock);
      expect(list.map((c) => c.id)).toEqual([CAMP_2_ID, CAMP_1_ID]);

      const created = await createClientCampaign(
        { organisationId: ORG_A_ID, name: 'Eid cookie boxes' },
        fetchMock,
      );
      expect(created.id).toBe(CAMP_2_ID);

      const detail = await fetchClientCampaign(
        { organisationId: ORG_A_ID, campaignId: CAMP_2_ID },
        fetchMock,
      );
      expect(detail?.campaign.step).toBe('budget');
      expect(detail?.organisation.name).toBe('Kanchan Bake House');
    });

    it('resolves a campaign across visible organisations when organisationId is omitted', async () => {
      const target = makeCampaign(CAMP_2_ID, ORG_B_ID, 'Winter launch');
      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        const href = String(url);
        if (href.startsWith('/api/v1/organisations?')) {
          return jsonResponse({
            items: [makeOrg(ORG_A_ID, 'Org A'), makeOrg(ORG_B_ID, 'Org B')],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
          });
        }
        if (href === `/api/v1/organisations/${ORG_B_ID}/campaigns/${CAMP_2_ID}`) {
          return jsonResponse({ campaign: target });
        }
        return jsonResponse({ error: { message: 'Not found' } }, 404);
      });

      const found = await fetchClientCampaign({ campaignId: CAMP_2_ID }, fetchMock);
      expect(found?.organisation.id).toBe(ORG_B_ID);
      expect(found?.campaign.name).toBe('Winter launch');
    });
  });

  describe('edge cases', () => {
    it('filters campaigns by step and case-insensitive search and parses steps', () => {
      const items = [
        makeCampaign(CAMP_1_ID, ORG_A_ID, 'Eid Cookie Boxes', { step: 'brief' }),
        makeCampaign(CAMP_2_ID, ORG_A_ID, 'Boishakh Sale', { step: 'live', stage: 'live' }),
      ];

      expect(filterClientCampaigns(items, { step: 'all', search: '  eid ' })).toHaveLength(1);
      expect(filterClientCampaigns(items, { step: 'live', search: '' })).toHaveLength(1);
      expect(parseCampaignStep('brief')).toBe('brief');
      expect(parseCampaignStep('plan')).toBe('budget');
      expect(parseCampaignStep('unknown')).toBeNull();
      expect(stepIndexFor('live')).toBe(3);
    });

    it('persists only valid UUID organisation selections in sessionStorage', () => {
      expect(isApiUuid(ORG_A_ID)).toBe(true);
      expect(isApiUuid('org-kanchan-bake-house')).toBe(false);

      writeSelectedOrganisationId('not-a-uuid');
      expect(readSelectedOrganisationId()).toBeNull();

      writeSelectedOrganisationId(ORG_A_ID);
      expect(readSelectedOrganisationId()).toBe(ORG_A_ID);
    });
  });

  describe('error cases', () => {
    it('returns null for non-UUID campaign ids and 404 cross-tenant lookups', async () => {
      const fetchMock = vi.fn<typeof fetch>(async () =>
        jsonResponse({ error: { message: 'Not found' } }, 404),
      );

      expect(await fetchClientCampaign({ campaignId: 'not-a-uuid' }, fetchMock)).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();

      expect(
        await fetchClientCampaign({ organisationId: ORG_A_ID, campaignId: CAMP_1_ID }, fetchMock),
      ).toBeNull();
    });

    it('throws ApiRequestError on 500 responses and rejects blank campaign names', async () => {
      const fetchMock = vi.fn<typeof fetch>(async () =>
        jsonResponse({ error: { message: 'Database unavailable' } }, 500),
      );

      await expect(fetchClientCampaigns(ORG_A_ID, fetchMock)).rejects.toThrow(ApiRequestError);
      await expect(
        createClientCampaign({ organisationId: ORG_A_ID, name: '   ' }, fetchMock),
      ).rejects.toThrow();
    });

    it('handles blocked sessionStorage without throwing', () => {
      window.sessionStorage.setItem(CLIENT_SELECTED_ORG_KEY, 'corrupt');
      expect(readSelectedOrganisationId()).toBeNull();

      vi.spyOn(window.sessionStorage, 'getItem').mockImplementation(() => {
        throw new Error('Blocked');
      });
      vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => {
        throw new Error('Blocked');
      });
      expect(() => writeSelectedOrganisationId(ORG_A_ID)).not.toThrow();
      expect(readSelectedOrganisationId()).toBeNull();
    });
  });
});
