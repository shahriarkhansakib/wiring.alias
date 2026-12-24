import {
  type ApiErrorDetail,
  ApproveBriefRequestSchema,
  BriefCampaignParamsSchema,
  type BriefDto,
  BriefIdParamsSchema,
  BriefOrganisationParamsSchema,
  type BriefQueueQuery,
  BriefQueueQuerySchema,
  type BriefQueueResponse,
  BriefQueueResponseSchema,
  BriefResponseSchema,
  type CampaignDto,
  GenerateBriefRequestSchema,
  GetOrganisationResponseSchema,
  LatestBriefResponseSchema,
  type ListBriefsResponse,
  ListBriefsResponseSchema,
  type Organisation,
  RequestBriefChangesRequestSchema,
  type RequestBriefChangesResponse,
  RequestBriefChangesResponseSchema,
} from '@alias/contracts';
import { fetchClientCampaign, isApiUuid } from './client-campaigns-api';
import { fetchOrganisationConversations } from './client-chat-api';
import { fetchOrganisations } from './organisations-api';

export class BriefsApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly details: ApiErrorDetail[];

  constructor(
    status: number,
    code: string | null = null,
    message?: string,
    details: ApiErrorDetail[] = [],
  ) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'BriefsApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function missingRequiredBriefFactsFromError(error: BriefsApiError): string[] {
  return error.details
    .filter((detail) => detail.code === 'MISSING_REQUIRED_FACT' && detail.path.length > 0)
    .map((detail) => detail.path);
}

export type AdminBriefReviewContext = {
  organisation: Organisation;
  brief: BriefDto;
  versions: BriefDto[];
  campaign: CampaignDto | null;
  primaryConversationId: string | null;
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

async function readApiError(
  response: Response,
): Promise<{ code: string | null; message: string | undefined; details: ApiErrorDetail[] }> {
  try {
    const payload: unknown = await response.json();
    if (
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      payload.error &&
      typeof payload.error === 'object'
    ) {
      const err = payload.error as { code?: unknown; message?: unknown; details?: unknown };
      const details = Array.isArray(err.details)
        ? err.details.filter(
            (item): item is ApiErrorDetail =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as { path?: unknown }).path === 'string' &&
              typeof (item as { message?: unknown }).message === 'string',
          )
        : [];
      return {
        code: typeof err.code === 'string' ? err.code : null,
        message: typeof err.message === 'string' ? err.message : undefined,
        details,
      };
    }
  } catch {
    // Ignore non-JSON error responses.
  }
  return { code: null, message: undefined, details: [] };
}

async function throwApiError(response: Response): Promise<never> {
  const { code, message, details } = await readApiError(response);
  throw new BriefsApiError(response.status, code, message, details);
}

/** Whether staff has already recorded an internal sign-off on this brief version. */
export function isBriefInternallyApproved(brief: Pick<BriefDto, 'staffApprovedAt'>): boolean {
  return brief.staffApprovedAt !== null;
}

/** Orders immutable brief versions newest first by version number. */
export function orderBriefVersionsNewestFirst(versions: readonly BriefDto[]): BriefDto[] {
  return [...versions].sort((a, b) => b.version - a.version);
}

/** Returns the highest-numbered brief version in `versions`, or `null` when empty. */
export function latestBriefVersion(versions: readonly BriefDto[]): BriefDto | null {
  if (versions.length === 0) return null;
  return orderBriefVersionsNewestFirst(versions)[0] ?? null;
}

/** Fetches the staff-only paginated brief review queue (`GET /api/v1/brief-queue`). */
export async function fetchBriefQueue(
  query: Partial<BriefQueueQuery> = {},
  fetchImpl: FetchFn = fetch,
): Promise<BriefQueueResponse> {
  const parsed = BriefQueueQuerySchema.parse(query);
  const params = new URLSearchParams({
    page: String(parsed.page),
    limit: String(parsed.limit),
  });
  const response = await fetchJson(
    `/api/v1/brief-queue?${params.toString()}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return BriefQueueResponseSchema.parse(await response.json());
}

/** Finds the client's change-request comment that triggered `currentVersion` (`version > 1`). */
export function answeredChangeRequestForVersion(
  versions: readonly BriefDto[],
  currentVersion: Pick<BriefDto, 'version'>,
): string | null {
  if (currentVersion.version <= 1) return null;
  const previous = versions.find((candidate) => candidate.version === currentVersion.version - 1);
  if (previous?.clientDecision === 'changes_requested' && previous.clientComment) {
    return previous.clientComment;
  }
  const latestRequested = orderBriefVersionsNewestFirst(versions).find(
    (candidate) =>
      candidate.version < currentVersion.version &&
      candidate.clientDecision === 'changes_requested' &&
      candidate.clientComment !== null,
  );
  return latestRequested?.clientComment ?? null;
}

/** Lists all visible brief versions for a campaign (oldest first per API contract). */
export async function fetchBriefVersions(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ListBriefsResponse> {
  const params = BriefCampaignParamsSchema.parse({ id: organisationId, campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/briefs?campaignId=${encodeURIComponent(params.campaignId)}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ListBriefsResponseSchema.parse(payload);
}

/** Fetches the latest visible brief version for a campaign, or `null` when none exists yet. */
export async function fetchLatestBrief(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<BriefDto | null> {
  const params = BriefCampaignParamsSchema.parse({ id: organisationId, campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/brief`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return LatestBriefResponseSchema.parse(payload).brief;
}

/** Generates deterministic v1 brief in `staff_review` from client & knowledge facts (staff only). */
export async function generateCampaignBrief(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<BriefDto> {
  const { id } = BriefOrganisationParamsSchema.parse({ id: organisationId });
  const body = GenerateBriefRequestSchema.parse({ campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/briefs`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return BriefResponseSchema.parse(payload).brief;
}

/**
 * Fetches one brief version by id. Returns `null` on 400/404 or non-UUID input so callers can
 * show `PageNotFound`; throws `BriefsApiError` on 403/5xx.
 */
export async function fetchBriefById(
  organisationId: string,
  briefId: string,
  fetchImpl: FetchFn = fetch,
): Promise<BriefDto | null> {
  const parsed = BriefIdParamsSchema.safeParse({ id: organisationId, briefId });
  if (!parsed.success) {
    return null;
  }
  const response = await fetchJson(
    `/api/v1/organisations/${parsed.data.id}/briefs/${parsed.data.briefId}`,
    undefined,
    fetchImpl,
  );
  if (response.status === 400 || response.status === 404) {
    return null;
  }
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return BriefResponseSchema.parse(payload).brief;
}

/** Approves a brief (staff internal sign-off, staff send-to-client, or client final approval). */
export async function approveBrief(
  organisationId: string,
  briefId: string,
  options: { internalOnly?: boolean } = {},
  fetchImpl: FetchFn = fetch,
): Promise<BriefDto> {
  const params = BriefIdParamsSchema.parse({ id: organisationId, briefId });
  const body = ApproveBriefRequestSchema.parse(
    options.internalOnly !== undefined ? { internalOnly: options.internalOnly } : {},
  );
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/briefs/${params.briefId}/approve`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return BriefResponseSchema.parse(payload).brief;
}

/** Records a client change request (`client_review` -> `changes_requested`) and creates next version. */
export async function requestBriefChanges(
  organisationId: string,
  briefId: string,
  input: { comment: string },
  fetchImpl: FetchFn = fetch,
): Promise<RequestBriefChangesResponse> {
  const params = BriefIdParamsSchema.parse({ id: organisationId, briefId });
  const body = RequestBriefChangesRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/briefs/${params.briefId}/request-changes`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return RequestBriefChangesResponseSchema.parse(payload);
}

/**
 * Loads full review context for `/admin/briefs/[id]`: resolves the owning organisation (either from
 * `organisationId` query param or by scanning accessible organisations), then fetches campaign
 * brief version history, campaign details, and primary inbox conversation link.
 */
export async function fetchBriefReviewContext(
  input: { organisationId?: string | null; briefId: string },
  fetchImpl: FetchFn = fetch,
): Promise<AdminBriefReviewContext | null> {
  const briefParsed = BriefOrganisationParamsSchema.safeParse({ id: input.briefId });
  if (!briefParsed.success) {
    return null;
  }
  const briefId = briefParsed.data.id;

  let organisation: Organisation | null = null;
  let brief: BriefDto | null = null;

  if (input.organisationId && isApiUuid(input.organisationId)) {
    const [orgResponse, resolvedBrief] = await Promise.all([
      fetchJson(
        `/api/v1/organisations/${encodeURIComponent(input.organisationId)}`,
        undefined,
        fetchImpl,
      ),
      fetchBriefById(input.organisationId, briefId, fetchImpl),
    ]);
    if (orgResponse.status === 400 || orgResponse.status === 404 || !resolvedBrief) {
      return null;
    }
    if (!orgResponse.ok) {
      return throwApiError(orgResponse);
    }
    const orgPayload: unknown = await orgResponse.json();
    organisation = GetOrganisationResponseSchema.parse(orgPayload).organisation;
    brief = resolvedBrief;
  } else {
    const organisations = await fetchOrganisations(fetchImpl);
    for (const candidate of organisations) {
      const resolvedBrief = await fetchBriefById(candidate.id, briefId, fetchImpl);
      if (resolvedBrief) {
        organisation = candidate;
        brief = resolvedBrief;
        break;
      }
    }
  }

  if (!organisation || !brief) {
    return null;
  }

  const [versionsRes, campaignItem, conversations] = await Promise.all([
    fetchBriefVersions(organisation.id, brief.campaignId, fetchImpl),
    fetchClientCampaign(
      { organisationId: organisation.id, campaignId: brief.campaignId },
      fetchImpl,
    ).catch(() => null),
    fetchOrganisationConversations(organisation.id, fetchImpl).catch(() => []),
  ]);

  const primaryConversation =
    conversations.find((candidate) => candidate.channel === 'website') ?? conversations[0] ?? null;

  return {
    organisation,
    brief,
    versions: versionsRes.items,
    campaign: campaignItem?.campaign ?? null,
    primaryConversationId: primaryConversation?.id ?? null,
  };
}
