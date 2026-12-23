// @vitest-environment happy-dom

import type { Organisation } from '@alias/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createOrganisation,
  fetchOrganisation,
  fetchOrganisationCampaigns,
  fetchOrganisations,
  isOrganisationUuid,
  OrganisationsApiError,
  readStoredOrganisationId,
  renameOrganisation,
  resolveSelectedOrganisationId,
  writeStoredOrganisationId,
} from './organisations-api';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const ORG_B_ID = '22222222-2222-4222-8222-222222222222';
const CAMP_ID = '33333333-3333-4333-8333-333333333333';

function makeOrg(id: string, name: string): Organisation {
  return {
    id,
    name,
    createdByUserId: USER_ID,
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('organisations-api', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  describe('happy paths', () => {
    it('fetches paginated organisations and sorts them alphabetically', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          jsonResponse({
            items: [makeOrg(ORG_B_ID, 'Zebra Bakery')],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            items: [makeOrg(ORG_A_ID, 'Alpha Crafts')],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          }),
        );

      const result = await fetchOrganisations(fetchMock);
      expect(result.map((o) => o.name)).toEqual(['Alpha Crafts', 'Zebra Bakery']);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('creates an organisation with trimmed name and parses the 201 response', async () => {
      const created = makeOrg(ORG_A_ID, 'Kanchan Bake House');
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ organisation: created }, 201));

      const result = await createOrganisation({ name: '  Kanchan Bake House  ' }, fetchMock);
      expect(result).toEqual(created);
      const init = fetchMock.mock.calls[0]?.[1];
      expect(init?.method).toBe('POST');
      expect(init?.body).toBe(JSON.stringify({ name: 'Kanchan Bake House' }));
    });

    it('loads a single organisation and its campaigns by UUID', async () => {
      const org = makeOrg(ORG_A_ID, 'Kanchan Bake House');
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ organisation: org }))
        .mockResolvedValueOnce(
          jsonResponse({
            items: [
              {
                id: CAMP_ID,
                organisationId: ORG_A_ID,
                number: 1,
                name: 'Eid Launch',
                stage: 'brief',
                step: 'brief',
                startedAt: '2026-12-19T10:00:00.000Z',
                createdByUserId: USER_ID,
                createdAt: '2026-12-19T10:00:00.000Z',
                updatedAt: '2026-12-19T10:00:00.000Z',
              },
            ],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          }),
        );

      expect(await fetchOrganisation(ORG_A_ID, fetchMock)).toEqual(org);
      const campaigns = await fetchOrganisationCampaigns(ORG_A_ID, fetchMock);
      expect(campaigns).toHaveLength(1);
      expect(campaigns[0]?.name).toBe('Eid Launch');
    });

    it('renames an organisation via PATCH /api/v1/organisations/{id} including Unicode names', async () => {
      const updated = makeOrg(ORG_A_ID, 'কাঞ্চন বেক হাউস');
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ organisation: updated }, 200));

      const result = await renameOrganisation(ORG_A_ID, { name: '  কাঞ্চন বেক হাউস  ' }, fetchMock);
      expect(result).toEqual(updated);
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/organisations/${ORG_A_ID}`,
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ name: 'কাঞ্চন বেক হাউস' }),
        }),
      );
    });
  });

  describe('edge cases', () => {
    it('resolves selected organisation with preferred, stored, and first-org fallbacks', () => {
      const orgs = [makeOrg(ORG_A_ID, 'Alpha'), makeOrg(ORG_B_ID, 'Beta')];
      expect(resolveSelectedOrganisationId(orgs, ORG_B_ID, ORG_A_ID)).toBe(ORG_B_ID);
      expect(resolveSelectedOrganisationId(orgs, 'unknown', ORG_B_ID)).toBe(ORG_B_ID);
      expect(resolveSelectedOrganisationId(orgs, null, 'unknown')).toBe(ORG_A_ID);
      expect(resolveSelectedOrganisationId([], ORG_A_ID, ORG_B_ID)).toBeNull();
    });

    it('persists only valid UUIDs in sessionStorage', () => {
      writeStoredOrganisationId('org-kanchan-bake-house');
      expect(readStoredOrganisationId()).toBeNull();
      writeStoredOrganisationId(ORG_A_ID);
      expect(readStoredOrganisationId()).toBe(ORG_A_ID);
      writeStoredOrganisationId(null);
      expect(readStoredOrganisationId()).toBeNull();
    });

    it('validates UUID format cleanly', () => {
      expect(isOrganisationUuid(ORG_A_ID)).toBe(true);
      expect(isOrganisationUuid('org-kanchan-bake-house')).toBe(false);
      expect(isOrganisationUuid('')).toBe(false);
      expect(isOrganisationUuid(null)).toBe(false);
    });
  });

  describe('error cases', () => {
    it('surfaces 409 ORGANISATION_LIMIT_REACHED with code and message', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 'ORGANISATION_LIMIT_REACHED',
              message: 'You have reached the maximum of 5 organisations',
            },
          },
          409,
        ),
      );

      await expect(
        createOrganisation({ name: 'Sixth Workspace' }, fetchMock),
      ).rejects.toMatchObject({
        name: 'OrganisationsApiError',
        status: 409,
        code: 'ORGANISATION_LIMIT_REACHED',
      });
    });

    it('returns null on 404 or invalid UUID in fetchOrganisation without calling fetch for invalid UUID', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404),
        );

      expect(await fetchOrganisation('not-a-uuid', fetchMock)).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();

      expect(await fetchOrganisation(ORG_A_ID, fetchMock)).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('throws OrganisationsApiError on 500 server failures', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ error: { code: 'INTERNAL', message: 'Boom' } }, 500));

      await expect(fetchOrganisations(fetchMock)).rejects.toBeInstanceOf(OrganisationsApiError);
    });

    it('surfaces 403 when a plain member attempts to rename an organisation', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 'FORBIDDEN',
              message:
                'Only an organisation owner or platform administrator can rename an organisation',
            },
          },
          403,
        ),
      );

      await expect(
        renameOrganisation(ORG_A_ID, { name: 'New Name' }, fetchMock),
      ).rejects.toMatchObject({
        name: 'OrganisationsApiError',
        status: 403,
        code: 'FORBIDDEN',
      });
    });
  });
});
