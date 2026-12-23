import type { CampaignDto, CampaignStep, Organisation } from '@alias/contracts';
import {
  ApiRequestError,
  fetchClientCampaign,
  fetchClientCampaigns,
  fetchClientOrganisations,
  isApiUuid,
  parseCampaignStep,
  stepIndexFor,
} from './client-campaigns-api';

export { ApiRequestError, isApiUuid, parseCampaignStep, stepIndexFor };

export type AdminCampaignItem = {
  organisation: Organisation;
  campaign: CampaignDto;
};

export type AdminCampaignDirectoryData = {
  organisations: Organisation[];
  items: AdminCampaignItem[];
};

type FetchFn = typeof fetch;

function compareNewestFirst(a: AdminCampaignItem, b: AdminCampaignItem): number {
  const startedDiff = Date.parse(b.campaign.startedAt) - Date.parse(a.campaign.startedAt);
  if (startedDiff !== 0 && !Number.isNaN(startedDiff)) return startedDiff;

  const createdDiff = Date.parse(b.campaign.createdAt) - Date.parse(a.campaign.createdAt);
  if (createdDiff !== 0 && !Number.isNaN(createdDiff)) return createdDiff;

  const numberDiff = b.campaign.number - a.campaign.number;
  if (numberDiff !== 0) return numberDiff;

  return b.campaign.id.localeCompare(a.campaign.id);
}

/**
 * Lists all organisations visible to the signed-in admin/staff user and all campaigns across them,
 * sorted newest first. Pagination is handled internally via `fetchClientOrganisations` and
 * `fetchClientCampaigns`.
 */
export async function listAdminCampaigns(
  fetchImpl: FetchFn = fetch,
): Promise<AdminCampaignDirectoryData> {
  const organisations = await fetchClientOrganisations(fetchImpl);
  const perOrg = await Promise.all(
    organisations.map(async (organisation): Promise<AdminCampaignItem[]> => {
      const campaigns = await fetchClientCampaigns(organisation.id, fetchImpl);
      return campaigns.map((campaign) => ({ organisation, campaign }));
    }),
  );

  const items = perOrg.flat().sort(compareNewestFirst);
  return { organisations, items };
}

/**
 * Fetches one campaign for the admin workspace. Returns `null` when the id is invalid, not found,
 * or inaccessible (400/404). Throws `ApiRequestError` on 5xx responses.
 */
export async function fetchAdminCampaign(
  input: { organisationId?: string | null; campaignId: string },
  fetchImpl: FetchFn = fetch,
): Promise<AdminCampaignItem | null> {
  return fetchClientCampaign(input, fetchImpl);
}

export function filterAdminCampaigns(
  items: readonly AdminCampaignItem[],
  filters: {
    organisationId: 'all' | string;
    step: 'all' | CampaignStep;
    search: string;
  },
): AdminCampaignItem[] {
  const query = filters.search.trim().toLowerCase();
  return items.filter(({ organisation, campaign }) => {
    if (filters.organisationId !== 'all' && organisation.id !== filters.organisationId) {
      return false;
    }
    if (filters.step !== 'all' && campaign.step !== filters.step) {
      return false;
    }
    if (!query) return true;
    return (
      campaign.name.toLowerCase().includes(query) || organisation.name.toLowerCase().includes(query)
    );
  });
}

export function adminCampaignHref(input: {
  organisationId: string;
  campaignId: string;
  step?: CampaignStep;
  planId?: string;
}): string {
  const params = new URLSearchParams({
    organisation: input.organisationId,
    campaign: input.campaignId,
  });
  if (input.step) {
    params.set('step', input.step);
  }
  if (input.planId) {
    params.set('plan', input.planId);
  }
  return `/admin/campaign?${params.toString()}`;
}
