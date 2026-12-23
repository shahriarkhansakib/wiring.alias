import {
  type CampaignDto,
  CreateOrganisationRequestSchema,
  CreateOrganisationResponseSchema,
  GetOrganisationResponseSchema,
  ListCampaignsResponseSchema,
  ListOrganisationsResponseSchema,
  MAX_ORGANISATIONS_PER_USER,
  type Organisation,
  OrganisationIdParamsSchema,
  RenameOrganisationRequestSchema,
  RenameOrganisationResponseSchema,
} from '@alias/contracts';
import { CLIENT_SELECTED_ORG_KEY } from './client-campaigns-api';

const PAGE_LIMIT = 100;

export { MAX_ORGANISATIONS_PER_USER };

export class OrganisationsApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null = null, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'OrganisationsApiError';
    this.status = status;
    this.code = code;
  }
}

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

async function readApiError(
  response: Response,
): Promise<{ code: string | null; message: string | undefined }> {
  try {
    const payload: unknown = await response.json();
    if (
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      payload.error &&
      typeof payload.error === 'object'
    ) {
      const err = payload.error as { code?: unknown; message?: unknown };
      return {
        code: typeof err.code === 'string' ? err.code : null,
        message: typeof err.message === 'string' ? err.message : undefined,
      };
    }
  } catch {
    // Ignore non-JSON error responses.
  }
  return { code: null, message: undefined };
}

/** Returns `true` when `value` is a valid organisation UUID. */
export function isOrganisationUuid(value: string | null | undefined): value is string {
  if (!value) return false;
  return OrganisationIdParamsSchema.safeParse({ id: value }).success;
}

/** Lists all organisations visible to the caller, sorted alphabetically by name. */
export async function fetchOrganisations(fetchImpl: FetchFn = fetch): Promise<Organisation[]> {
  const organisations: Organisation[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations?page=${page}&limit=${PAGE_LIMIT}`,
      undefined,
      fetchImpl,
    );
    if (!response.ok) {
      const { code, message } = await readApiError(response);
      throw new OrganisationsApiError(response.status, code, message);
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

/** Creates a new organisation (workspace) for the signed-in user (max 5 per user). */
export async function createOrganisation(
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
    const { code, message } = await readApiError(response);
    throw new OrganisationsApiError(response.status, code, message);
  }
  const payload: unknown = await response.json();
  return CreateOrganisationResponseSchema.parse(payload).organisation;
}

/** Renames an existing organisation (`PATCH /api/v1/organisations/{id}`). Owners and staff only. */
export async function renameOrganisation(
  organisationId: string,
  input: { name: string },
  fetchImpl: FetchFn = fetch,
): Promise<Organisation> {
  if (!isOrganisationUuid(organisationId)) {
    throw new OrganisationsApiError(400, 'INVALID_ID', 'Invalid organisation id');
  }
  const body = RenameOrganisationRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    const { code, message } = await readApiError(response);
    throw new OrganisationsApiError(response.status, code, message);
  }
  const payload: unknown = await response.json();
  return RenameOrganisationResponseSchema.parse(payload).organisation;
}

/**
 * Loads one organisation by UUID (`GET /api/v1/organisations/{id}`).
 * Returns `null` when the ID is not a valid UUID or the API returns `404`.
 */
export async function fetchOrganisation(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<Organisation | null> {
  if (!isOrganisationUuid(organisationId)) return null;
  const response = await fetchJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}`,
    undefined,
    fetchImpl,
  );
  if (response.status === 400 || response.status === 404) {
    return null;
  }
  if (!response.ok) {
    const { code, message } = await readApiError(response);
    throw new OrganisationsApiError(response.status, code, message);
  }
  const payload: unknown = await response.json();
  return GetOrganisationResponseSchema.parse(payload).organisation;
}

/** Lists campaigns for a single organisation (`GET /api/v1/organisations/{id}/campaigns`). */
export async function fetchOrganisationCampaigns(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CampaignDto[]> {
  if (!isOrganisationUuid(organisationId)) return [];
  const campaigns: CampaignDto[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns?page=${page}&limit=${PAGE_LIMIT}`,
      undefined,
      fetchImpl,
    );
    if (response.status === 404) return [];
    if (!response.ok) {
      const { code, message } = await readApiError(response);
      throw new OrganisationsApiError(response.status, code, message);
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

/** Resolves the active organisation ID from an optional requested ID, stored ID, or first org. */
export function resolveSelectedOrganisationId(
  organisations: readonly Organisation[],
  preferredId: string | null | undefined,
  storedId: string | null | undefined,
): string | null {
  if (organisations.length === 0) return null;
  if (preferredId && organisations.some((org) => org.id === preferredId)) {
    return preferredId;
  }
  if (storedId && organisations.some((org) => org.id === storedId)) {
    return storedId;
  }
  return organisations[0]?.id ?? null;
}

export function readStoredOrganisationId(): string | null {
  try {
    const value = window.sessionStorage.getItem(CLIENT_SELECTED_ORG_KEY);
    return isOrganisationUuid(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeStoredOrganisationId(organisationId: string | null): void {
  try {
    if (!organisationId || !isOrganisationUuid(organisationId)) {
      window.sessionStorage.removeItem(CLIENT_SELECTED_ORG_KEY);
      return;
    }
    window.sessionStorage.setItem(CLIENT_SELECTED_ORG_KEY, organisationId);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}
