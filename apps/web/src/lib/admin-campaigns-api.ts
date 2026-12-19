import {
  CAMPAIGN_STEPS,
  type CampaignDto,
  CampaignOrganisationParamsSchema,
  CampaignResponseSchema,
  type CampaignStep,
  GetOrganisationResponseSchema,
  ListCampaignsResponseSchema,
  ListOrganisationsResponseSchema,
  type Organisation,
} from '@alias/contracts';

const PAGE_LIMIT = 100;
const ORG_BATCH_SIZE = 10;

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export type AdminCampaignListItem = {
  organisation: Organisation;
  campaign: CampaignDto;
};

export type AdminCampaignsResult = {
  organisations: Organisation[];
  items: AdminCampaignListItem[];
};

type FetchFn = typeof fetch;

async function fetchJson(url: string, fetchImpl: FetchFn): Promise<Response> {
  return fetchImpl(url, {
    credentials: 'same-origin',
    cache: 'no-store',
  });
}

export async function fetchAllOrganisations(fetchImpl: FetchFn = fetch): Promise<Organisation[]> {
  const organisations: Organisation[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations?page=${page}&limit=${PAGE_LIMIT}`,
      fetchImpl,
    );
    if (!response.ok) {
      throw new ApiRequestError(response.status);
    }
    const payload: unknown = await response.json();
    const parsed = ListOrganisationsResponseSchema.parse(payload);
    organisations.push(...parsed.items);

    if (parsed.pagination.totalPages === 0 || page >= parsed.pagination.totalPages) {
      break;
    }
    page += 1;
  }

  return organisations;
}

export async function fetchOrganisationCampaigns(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CampaignDto[]> {
  const campaigns: CampaignDto[] = [];
  let page = 1;
  const encodedId = encodeURIComponent(organisationId);

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations/${encodedId}/campaigns?page=${page}&limit=${PAGE_LIMIT}`,
      fetchImpl,
    );
    if (!response.ok) {
      throw new ApiRequestError(response.status);
    }
    const payload: unknown = await response.json();
    const parsed = ListCampaignsResponseSchema.parse(payload);
    campaigns.push(...parsed.items);

    if (parsed.pagination.totalPages === 0 || page >= parsed.pagination.totalPages) {
      break;
    }
    page += 1;
  }

  return campaigns;
}

function compareCampaignItemsNewestFirst(
  a: AdminCampaignListItem,
  b: AdminCampaignListItem,
): number {
  const startedDiff = Date.parse(b.campaign.startedAt) - Date.parse(a.campaign.startedAt);
  if (startedDiff !== 0 && !Number.isNaN(startedDiff)) return startedDiff;

  const createdDiff = Date.parse(b.campaign.createdAt) - Date.parse(a.campaign.createdAt);
  if (createdDiff !== 0 && !Number.isNaN(createdDiff)) return createdDiff;

  const numberDiff = b.campaign.number - a.campaign.number;
  if (numberDiff !== 0) return numberDiff;

  return b.campaign.id.localeCompare(a.campaign.id);
}

export async function listAdminCampaigns(
  fetchImpl: FetchFn = fetch,
): Promise<AdminCampaignsResult> {
  const organisations = await fetchAllOrganisations(fetchImpl);
  const items: AdminCampaignListItem[] = [];

  for (let i = 0; i < organisations.length; i += ORG_BATCH_SIZE) {
    const batch = organisations.slice(i, i + ORG_BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (organisation) => {
        const campaigns = await fetchOrganisationCampaigns(organisation.id, fetchImpl);
        return campaigns.map((campaign) => ({ organisation, campaign }));
      }),
    );
    for (const group of batchResults) {
      items.push(...group);
    }
  }

  items.sort(compareCampaignItemsNewestFirst);
  const sortedOrganisations = [...organisations].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );

  return {
    organisations: sortedOrganisations,
    items,
  };
}

export async function fetchAdminCampaign(
  input: { organisationId?: string | null; campaignId: string },
  fetchImpl: FetchFn = fetch,
): Promise<AdminCampaignListItem | null> {
  const campaignIdParsed = CampaignOrganisationParamsSchema.safeParse({ id: input.campaignId });
  if (!campaignIdParsed.success) {
    return null;
  }

  if (input.organisationId) {
    const orgIdParsed = CampaignOrganisationParamsSchema.safeParse({ id: input.organisationId });
    if (!orgIdParsed.success) {
      return null;
    }

    const encodedOrgId = encodeURIComponent(orgIdParsed.data.id);
    const encodedCampaignId = encodeURIComponent(campaignIdParsed.data.id);

    const [orgResponse, campaignResponse] = await Promise.all([
      fetchJson(`/api/v1/organisations/${encodedOrgId}`, fetchImpl),
      fetchJson(`/api/v1/organisations/${encodedOrgId}/campaigns/${encodedCampaignId}`, fetchImpl),
    ]);

    if (
      orgResponse.status === 400 ||
      orgResponse.status === 404 ||
      campaignResponse.status === 400 ||
      campaignResponse.status === 404
    ) {
      return null;
    }
    if (!orgResponse.ok) {
      throw new ApiRequestError(orgResponse.status);
    }
    if (!campaignResponse.ok) {
      throw new ApiRequestError(campaignResponse.status);
    }

    const [orgPayload, campaignPayload]: [unknown, unknown] = await Promise.all([
      orgResponse.json(),
      campaignResponse.json(),
    ]);

    const { organisation } = GetOrganisationResponseSchema.parse(orgPayload);
    const { campaign } = CampaignResponseSchema.parse(campaignPayload);
    return { organisation, campaign };
  }

  const { items } = await listAdminCampaigns(fetchImpl);
  return items.find((item) => item.campaign.id === campaignIdParsed.data.id) ?? null;
}

export function parseCampaignStep(value: string | null): CampaignStep | null {
  if (!value) return null;
  return (CAMPAIGN_STEPS as readonly string[]).includes(value) ? (value as CampaignStep) : null;
}

export function stepIndexFor(step: CampaignStep): number {
  return CAMPAIGN_STEPS.indexOf(step);
}

export function filterAdminCampaigns(
  items: readonly AdminCampaignListItem[],
  filters: {
    organisationId: string;
    step: 'all' | CampaignStep;
    search: string;
  },
): AdminCampaignListItem[] {
  const query = filters.search.trim().toLowerCase();

  return items.filter((item) => {
    if (filters.organisationId !== 'all' && item.organisation.id !== filters.organisationId) {
      return false;
    }
    if (filters.step !== 'all' && item.campaign.step !== filters.step) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      item.campaign.name.toLowerCase().includes(query) ||
      item.organisation.name.toLowerCase().includes(query)
    );
  });
}
