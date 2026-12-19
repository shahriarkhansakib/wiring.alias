import {
  CAMPAIGN_STEPS,
  type CampaignDto,
  CampaignOrganisationParamsSchema,
  CampaignResponseSchema,
  type CampaignStep,
  CreateCampaignRequestSchema,
  CreateOrganisationRequestSchema,
  CreateOrganisationResponseSchema,
  GetOrganisationResponseSchema,
  ListCampaignsResponseSchema,
  ListOrganisationsResponseSchema,
  type Organisation,
} from '@alias/contracts';

const PAGE_LIMIT = 100;
export const CLIENT_SELECTED_ORG_KEY = 'alias.clientSelectedOrganisationId';

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export type ClientCampaignItem = {
  organisation: Organisation;
  campaign: CampaignDto;
};

type FetchFn = typeof fetch;

async function fetchJson(
  url: string,
  init: RequestInit | undefined,
  fetchImpl: FetchFn,
): Promise<Response> {
  return fetchImpl(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
  });
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
  try {
    const payload: unknown = await response.json();
    if (
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      payload.error &&
      typeof payload.error === 'object' &&
      'message' in payload.error &&
      typeof payload.error.message === 'string'
    ) {
      return payload.error.message;
    }
  } catch {
    // Ignore non-JSON error responses.
  }
  return undefined;
}

/** Returns `true` when `value` is a valid UUID (real API id, vs. legacy demo slug). */
export function isApiUuid(value: string | null | undefined): value is string {
  if (!value) return false;
  return CampaignOrganisationParamsSchema.safeParse({ id: value }).success;
}

/** Lists all organisations visible to the signed-in client, sorted alphabetically by name. */
export async function fetchClientOrganisations(
  fetchImpl: FetchFn = fetch,
): Promise<Organisation[]> {
  const organisations: Organisation[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations?page=${page}&limit=${PAGE_LIMIT}`,
      undefined,
      fetchImpl,
    );
    if (!response.ok) {
      throw new ApiRequestError(response.status, await readErrorMessage(response));
    }
    const payload: unknown = await response.json();
    const parsed = ListOrganisationsResponseSchema.parse(payload);
    organisations.push(...parsed.items);

    if (parsed.pagination.totalPages === 0 || page >= parsed.pagination.totalPages) {
      break;
    }
    page += 1;
  }

  return organisations.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

/** Creates a new organisation (workspace) for the signed-in client (max 5 per user). */
export async function createClientOrganisation(
  input: { name: string },
  fetchImpl: FetchFn = fetch,
): Promise<Organisation> {
  const body = CreateOrganisationRequestSchema.parse(input);
  const response = await fetchJson(
    '/api/v1/organisations',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    throw new ApiRequestError(response.status, await readErrorMessage(response));
  }
  const payload: unknown = await response.json();
  return CreateOrganisationResponseSchema.parse(payload).organisation;
}

function compareCampaignsNewestFirst(a: CampaignDto, b: CampaignDto): number {
  const startedDiff = Date.parse(b.startedAt) - Date.parse(a.startedAt);
  if (startedDiff !== 0 && !Number.isNaN(startedDiff)) return startedDiff;

  const createdDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (createdDiff !== 0 && !Number.isNaN(createdDiff)) return createdDiff;

  const numberDiff = b.number - a.number;
  if (numberDiff !== 0) return numberDiff;

  return b.id.localeCompare(a.id);
}

/** Lists all campaigns for one organisation, sorted newest first. */
export async function fetchClientCampaigns(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CampaignDto[]> {
  const parsedOrg = CampaignOrganisationParamsSchema.parse({ id: organisationId });
  const encodedId = encodeURIComponent(parsedOrg.id);
  const campaigns: CampaignDto[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations/${encodedId}/campaigns?page=${page}&limit=${PAGE_LIMIT}`,
      undefined,
      fetchImpl,
    );
    if (!response.ok) {
      throw new ApiRequestError(response.status, await readErrorMessage(response));
    }
    const payload: unknown = await response.json();
    const parsed = ListCampaignsResponseSchema.parse(payload);
    campaigns.push(...parsed.items);

    if (parsed.pagination.totalPages === 0 || page >= parsed.pagination.totalPages) {
      break;
    }
    page += 1;
  }

  return campaigns.sort(compareCampaignsNewestFirst);
}

/** Creates a brand-new blank campaign (starting at stage `brief`) for the organisation. */
export async function createClientCampaign(
  input: { organisationId: string; name: string },
  fetchImpl: FetchFn = fetch,
): Promise<CampaignDto> {
  const parsedOrg = CampaignOrganisationParamsSchema.parse({ id: input.organisationId });
  const body = CreateCampaignRequestSchema.parse({ name: input.name });
  const encodedId = encodeURIComponent(parsedOrg.id);

  const response = await fetchJson(
    `/api/v1/organisations/${encodedId}/campaigns`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    throw new ApiRequestError(response.status, await readErrorMessage(response));
  }
  const payload: unknown = await response.json();
  return CampaignResponseSchema.parse(payload).campaign;
}

/**
 * Fetches one campaign for the signed-in client. Returns `null` when the id is invalid, not
 * found, or belongs to another organisation (400/404). Throws `ApiRequestError` on 5xx.
 */
export async function fetchClientCampaign(
  input: { organisationId?: string | null; campaignId: string },
  fetchImpl: FetchFn = fetch,
): Promise<ClientCampaignItem | null> {
  const campaignIdParsed = CampaignOrganisationParamsSchema.safeParse({ id: input.campaignId });
  if (!campaignIdParsed.success) {
    return null;
  }

  if (input.organisationId && isApiUuid(input.organisationId)) {
    const encodedOrgId = encodeURIComponent(input.organisationId);
    const encodedCampaignId = encodeURIComponent(campaignIdParsed.data.id);

    const [orgResponse, campaignResponse] = await Promise.all([
      fetchJson(`/api/v1/organisations/${encodedOrgId}`, undefined, fetchImpl),
      fetchJson(
        `/api/v1/organisations/${encodedOrgId}/campaigns/${encodedCampaignId}`,
        undefined,
        fetchImpl,
      ),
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
      throw new ApiRequestError(orgResponse.status, await readErrorMessage(orgResponse));
    }
    if (!campaignResponse.ok) {
      throw new ApiRequestError(campaignResponse.status, await readErrorMessage(campaignResponse));
    }

    const [orgPayload, campaignPayload]: [unknown, unknown] = await Promise.all([
      orgResponse.json(),
      campaignResponse.json(),
    ]);
    const { organisation } = GetOrganisationResponseSchema.parse(orgPayload);
    const { campaign } = CampaignResponseSchema.parse(campaignPayload);
    return { organisation, campaign };
  }

  const organisations = await fetchClientOrganisations(fetchImpl);
  for (const organisation of organisations) {
    const encodedOrgId = encodeURIComponent(organisation.id);
    const encodedCampaignId = encodeURIComponent(campaignIdParsed.data.id);
    const response = await fetchJson(
      `/api/v1/organisations/${encodedOrgId}/campaigns/${encodedCampaignId}`,
      undefined,
      fetchImpl,
    );
    if (response.status === 400 || response.status === 404) {
      continue;
    }
    if (!response.ok) {
      throw new ApiRequestError(response.status, await readErrorMessage(response));
    }
    const payload: unknown = await response.json();
    const { campaign } = CampaignResponseSchema.parse(payload);
    return { organisation, campaign };
  }

  return null;
}

export function parseCampaignStep(value: string | null | undefined): CampaignStep | null {
  if (!value) return null;
  if (value === 'plan') return 'budget';
  return (CAMPAIGN_STEPS as readonly string[]).includes(value) ? (value as CampaignStep) : null;
}

export function stepIndexFor(step: CampaignStep): number {
  return CAMPAIGN_STEPS.indexOf(step);
}

export function filterClientCampaigns(
  campaigns: readonly CampaignDto[],
  filters: {
    step: 'all' | CampaignStep;
    search: string;
  },
): CampaignDto[] {
  const query = filters.search.trim().toLowerCase();
  return campaigns.filter((campaign) => {
    if (filters.step !== 'all' && campaign.step !== filters.step) {
      return false;
    }
    if (!query) return true;
    return campaign.name.toLowerCase().includes(query);
  });
}

export function readSelectedOrganisationId(): string | null {
  try {
    const stored = window.sessionStorage.getItem(CLIENT_SELECTED_ORG_KEY);
    return isApiUuid(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeSelectedOrganisationId(organisationId: string): void {
  if (!isApiUuid(organisationId)) return;
  try {
    window.sessionStorage.setItem(CLIENT_SELECTED_ORG_KEY, organisationId);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}
