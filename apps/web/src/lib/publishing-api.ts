import {
  type ApiAnalyticsOverviewResponse,
  ApiAnalyticsOverviewResponseSchema,
  type ApiCampaignMetricsResponse,
  type ApiErrorDetail,
  ApiErrorDetailSchema,
  type ApiMetaConnectionResponse,
  ApiMetaConnectionResponseSchema,
  type ApiPostAnalyticsResponse,
  ApiPostAnalyticsResponseSchema,
  type ApiPublishedCampaignResponse,
  ApiPublishedCampaignResponseSchema,
  type ApiPublishedPostResponse,
  ApiPublishedPostResponseSchema,
  type ConnectMetaRequest,
  ConnectMetaRequestSchema,
  type CreatePublishedPostRequest,
  CreatePublishedPostRequestSchema,
  DeleteCampaignResultsResponseSchema,
  ListCampaignInsightsResponseSchema,
  ListCampaignMetricsResponseSchema,
  ListPostAnalyticsResponseSchema,
  ListPublishedPostsResponseSchema,
  type PublishCampaignRequest,
  PublishCampaignRequestSchema,
  type PublishingMetaPlatform,
  type PublishingQueueQuery,
  PublishingQueueQuerySchema,
  type PublishingQueueResponse,
  PublishingQueueResponseSchema,
  type RecordCampaignResultsRequest,
  RecordCampaignResultsRequestSchema,
  type UpdateCampaignResultsRequest,
  UpdateCampaignResultsRequestSchema,
} from '@alias/contracts';

export class PublishingApiError extends Error {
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
    this.name = 'PublishingApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** True when the API gave this machine-readable reason. */
  hasDetail(code: string): boolean {
    return this.details.some((detail) => detail.code === code);
  }
}

type FetchFn = typeof fetch;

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
      const details = ApiErrorDetailSchema.array().safeParse(err.details);
      return {
        code: typeof err.code === 'string' ? err.code : null,
        message: typeof err.message === 'string' ? err.message : undefined,
        details: details.success ? details.data : [],
      };
    }
  } catch {
    // Non-JSON error body
  }
  return { code: null, message: undefined, details: [] };
}

async function requestJson<T>(
  url: string,
  init: RequestInit | undefined,
  parse: (data: unknown) => T,
  fetchImpl: FetchFn,
): Promise<T> {
  const response = await fetchImpl(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const err = await readApiError(response);
    throw new PublishingApiError(response.status, err.code, err.message, err.details);
  }
  return parse(await response.json());
}

export function getMetaConnectionApi(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiMetaConnectionResponse> {
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/meta-connection`,
    undefined,
    (data) => ApiMetaConnectionResponseSchema.parse(data),
    fetchImpl,
  );
}

export function connectMetaApi(
  organisationId: string,
  input: ConnectMetaRequest,
  fetchImpl: FetchFn = fetch,
): Promise<ApiMetaConnectionResponse> {
  const body = ConnectMetaRequestSchema.parse(input);
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/meta-connection/connect`,
    { method: 'POST', body: JSON.stringify(body) },
    (data) => ApiMetaConnectionResponseSchema.parse(data),
    fetchImpl,
  );
}

export function disconnectMetaApi(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiMetaConnectionResponse> {
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/meta-connection/disconnect`,
    { method: 'POST' },
    (data) => ApiMetaConnectionResponseSchema.parse(data),
    fetchImpl,
  );
}

export async function getPublishingQueue(
  query: Partial<PublishingQueueQuery> = {},
  fetchImpl: FetchFn = fetch,
): Promise<PublishingQueueResponse> {
  const parsed = PublishingQueueQuerySchema.parse(query);
  const params = new URLSearchParams({
    page: String(parsed.page),
    limit: String(parsed.limit),
  });
  if (parsed.readyToPublish) params.set('readyToPublish', 'true');
  return requestJson(
    `/api/v1/publishing-queue?${params.toString()}`,
    undefined,
    (raw) => PublishingQueueResponseSchema.parse(raw),
    fetchImpl,
  );
}

export function listPublishingQueueApi(
  query: Partial<PublishingQueueQuery> = {},
  fetchImpl: FetchFn = fetch,
): Promise<PublishingQueueResponse> {
  return getPublishingQueue(query, fetchImpl);
}

export async function getPublishedCampaignApi(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedCampaignResponse | null> {
  try {
    return await requestJson(
      `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/published`,
      undefined,
      (data) => ApiPublishedCampaignResponseSchema.parse(data),
      fetchImpl,
    );
  } catch (error) {
    if (error instanceof PublishingApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function publishCampaignApi(
  organisationId: string,
  campaignId: string,
  input: PublishCampaignRequest,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedCampaignResponse> {
  const body = PublishCampaignRequestSchema.parse(input);
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/publish`,
    { method: 'POST', body: JSON.stringify(body) },
    (data) => ApiPublishedCampaignResponseSchema.parse(data),
    fetchImpl,
  );
}

export function pauseCampaign(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedCampaignResponse> {
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/pause`,
    { method: 'POST' },
    (data) => ApiPublishedCampaignResponseSchema.parse(data),
    fetchImpl,
  );
}

export function resumeCampaign(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedCampaignResponse> {
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/resume`,
    { method: 'POST' },
    (data) => ApiPublishedCampaignResponseSchema.parse(data),
    fetchImpl,
  );
}

export function endCampaign(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedCampaignResponse> {
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/end`,
    { method: 'POST' },
    (data) => ApiPublishedCampaignResponseSchema.parse(data),
    fetchImpl,
  );
}

export async function listPublishedPostsApi(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedPostResponse[]> {
  const data = await requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/published-posts`,
    undefined,
    (raw) => ListPublishedPostsResponseSchema.parse(raw),
    fetchImpl,
  );
  return data.items;
}

export function createPublishedPostApi(
  organisationId: string,
  campaignId: string,
  input: CreatePublishedPostRequest,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPublishedPostResponse> {
  const body = CreatePublishedPostRequestSchema.parse(input);
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/posts`,
    { method: 'POST', body: JSON.stringify(body) },
    (data) => ApiPublishedPostResponseSchema.parse(data),
    fetchImpl,
  );
}

export function recordCampaignResultsApi(
  organisationId: string,
  campaignId: string,
  input: RecordCampaignResultsRequest,
  fetchImpl: FetchFn = fetch,
): Promise<ApiCampaignMetricsResponse> {
  const body = RecordCampaignResultsRequestSchema.parse(input);
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/results`,
    { method: 'POST', body: JSON.stringify(body) },
    (data) => ListCampaignMetricsResponseSchema.shape.items.element.parse(data),
    fetchImpl,
  );
}

function campaignResultUrl(organisationId: string, campaignId: string, resultId: string): string {
  return `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/results/${encodeURIComponent(resultId)}`;
}

/** Corrects a recorded period. A 409 says why through `PublishingApiError.hasDetail`. */
export function updateCampaignResultsApi(
  organisationId: string,
  campaignId: string,
  resultId: string,
  input: UpdateCampaignResultsRequest,
  fetchImpl: FetchFn = fetch,
): Promise<ApiCampaignMetricsResponse> {
  const body = UpdateCampaignResultsRequestSchema.parse(input);
  return requestJson(
    campaignResultUrl(organisationId, campaignId, resultId),
    { method: 'PUT', body: JSON.stringify(body) },
    (data) => ListCampaignMetricsResponseSchema.shape.items.element.parse(data),
    fetchImpl,
  );
}

/** Deletes a recorded period. The campaign stays published. */
export async function deleteCampaignResultsApi(
  organisationId: string,
  campaignId: string,
  resultId: string,
  fetchImpl: FetchFn = fetch,
): Promise<void> {
  await requestJson(
    campaignResultUrl(organisationId, campaignId, resultId),
    { method: 'DELETE' },
    (data) => DeleteCampaignResultsResponseSchema.parse(data),
    fetchImpl,
  );
}

export async function listCampaignMetricsApi(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiCampaignMetricsResponse[]> {
  const data = await requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/metrics`,
    undefined,
    (raw) => ListCampaignMetricsResponseSchema.parse(raw),
    fetchImpl,
  );
  return data.items;
}

export async function listCampaignInsightsApi(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
) {
  const data = await requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/campaigns/${encodeURIComponent(campaignId)}/insights`,
    undefined,
    (raw) => ListCampaignInsightsResponseSchema.parse(raw),
    fetchImpl,
  );
  return data.items;
}

export function getAnalyticsOverviewApi(
  organisationId: string,
  platform: PublishingMetaPlatform | 'all' = 'all',
  fetchImpl: FetchFn = fetch,
): Promise<ApiAnalyticsOverviewResponse> {
  const query = platform !== 'all' ? `?platform=${encodeURIComponent(platform)}` : '';
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/analytics/overview${query}`,
    undefined,
    (data) => ApiAnalyticsOverviewResponseSchema.parse(data),
    fetchImpl,
  );
}

export async function listPostAnalyticsApi(
  organisationId: string,
  platform: PublishingMetaPlatform | 'all' = 'all',
  fetchImpl: FetchFn = fetch,
): Promise<ApiPostAnalyticsResponse[]> {
  const query = platform !== 'all' ? `?platform=${encodeURIComponent(platform)}` : '';
  const data = await requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/analytics/posts${query}`,
    undefined,
    (raw) => ListPostAnalyticsResponseSchema.parse(raw),
    fetchImpl,
  );
  return data.items;
}

export function getPostAnalyticsApi(
  organisationId: string,
  postId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ApiPostAnalyticsResponse> {
  return requestJson(
    `/api/v1/organisations/${encodeURIComponent(organisationId)}/published-posts/${encodeURIComponent(postId)}/analytics`,
    undefined,
    (data) => ApiPostAnalyticsResponseSchema.parse(data),
    fetchImpl,
  );
}
