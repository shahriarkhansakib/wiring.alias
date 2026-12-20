import {
  type ClientFactsResponse,
  ClientFactsResponseSchema,
  CreateKnowledgeFactRequestSchema,
  type DeleteKnowledgeFactResponse,
  DeleteKnowledgeFactResponseSchema,
  FactsOrganisationParamsSchema,
  type KnowledgeFactDto,
  KnowledgeFactParamsSchema,
  KnowledgeFactResponseSchema,
  ListKnowledgeFactsResponseSchema,
  type UpdateClientFactsRequest,
  UpdateClientFactsRequestSchema,
  UpdateKnowledgeFactRequestSchema,
} from '@alias/contracts';

const PAGE_LIMIT = 100;

export class AdminFactsApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null = null, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'AdminFactsApiError';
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

async function throwApiError(response: Response): Promise<never> {
  const { code, message } = await readApiError(response);
  throw new AdminFactsApiError(response.status, code, message);
}

/** Fetches the structured 45-field ClientFacts record for one organisation (staff only). */
export async function fetchClientFacts(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ClientFactsResponse> {
  const { id } = FactsOrganisationParamsSchema.parse({ id: organisationId });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/client-facts`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ClientFactsResponseSchema.parse(payload);
}

/** Partially updates structured ClientFacts fields for one organisation (staff only). */
export async function patchClientFacts(
  organisationId: string,
  patch: UpdateClientFactsRequest,
  fetchImpl: FetchFn = fetch,
): Promise<ClientFactsResponse> {
  const { id } = FactsOrganisationParamsSchema.parse({ id: organisationId });
  const body = UpdateClientFactsRequestSchema.parse(patch);
  const response = await fetchJson(
    `/api/v1/organisations/${id}/client-facts`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ClientFactsResponseSchema.parse(payload);
}

/** Lists all KnowledgeFacts for one organisation across pages, newest first. */
export async function fetchKnowledgeFacts(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<KnowledgeFactDto[]> {
  const { id } = FactsOrganisationParamsSchema.parse({ id: organisationId });
  const items: KnowledgeFactDto[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/organisations/${id}/knowledge-facts?page=${page}&limit=${PAGE_LIMIT}`,
      undefined,
      fetchImpl,
    );
    if (!response.ok) {
      return throwApiError(response);
    }
    const payload: unknown = await response.json();
    const parsed = ListKnowledgeFactsResponseSchema.parse(payload);
    items.push(...parsed.items);

    if (parsed.pagination.totalPages === 0 || page >= parsed.pagination.totalPages) {
      break;
    }
    page += 1;
  }

  return items;
}

/** Creates a KnowledgeFact (`source: 'chat'`) for one organisation. */
export async function createKnowledgeFact(
  organisationId: string,
  input: { statement: string; campaignId?: string | null },
  fetchImpl: FetchFn = fetch,
): Promise<KnowledgeFactDto> {
  const { id } = FactsOrganisationParamsSchema.parse({ id: organisationId });
  const body = CreateKnowledgeFactRequestSchema.parse({
    statement: input.statement,
    campaignId: input.campaignId ?? null,
    source: 'chat',
  });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/knowledge-facts`,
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
  return KnowledgeFactResponseSchema.parse(payload).fact;
}

/** Updates an existing KnowledgeFact's statement within an organisation. */
export async function updateKnowledgeFact(
  organisationId: string,
  factId: string,
  input: { statement: string },
  fetchImpl: FetchFn = fetch,
): Promise<KnowledgeFactDto> {
  const params = KnowledgeFactParamsSchema.parse({ id: organisationId, factId });
  const body = UpdateKnowledgeFactRequestSchema.parse({ statement: input.statement });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/knowledge-facts/${params.factId}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return KnowledgeFactResponseSchema.parse(payload).fact;
}

/** Deletes a KnowledgeFact within an organisation. */
export async function deleteKnowledgeFact(
  organisationId: string,
  factId: string,
  fetchImpl: FetchFn = fetch,
): Promise<DeleteKnowledgeFactResponse> {
  const params = KnowledgeFactParamsSchema.parse({ id: organisationId, factId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/knowledge-facts/${params.factId}`,
    { method: 'DELETE' },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return DeleteKnowledgeFactResponseSchema.parse(payload);
}
