import {
  type BoardAssetKind,
  BoardAssetParamsSchema,
  type BoardAssetTag,
  BoardFolderParamsSchema,
  BoardIdeaParamsSchema,
  CreateBoardAssetRequestSchema,
  CreateBoardFolderRequestSchema,
  CreateBoardIdeaRequestSchema,
  type CreativeBoardResponse,
  CreativeBoardResponseSchema,
  CreativeCampaignParamsSchema,
  CreativeItemParamsSchema,
  CreativeOrganisationParamsSchema,
  type CreativeQueueQuery,
  CreativeQueueQuerySchema,
  type CreativeQueueResponse,
  CreativeQueueResponseSchema,
  type CreativeSetDto,
  CreativeSetParamsSchema,
  type CreativeSetResponse,
  CreativeSetResponseSchema,
  type FolderAssetInput,
  type FolderTextFileInput,
  type ListCreativeSetsResponse,
  ListCreativeSetsResponseSchema,
  RegenerateCreativeRequestSchema,
  RenameBoardFolderRequestSchema,
  ReorderIdsRequestSchema,
  RequestCreativeSetChangesRequestSchema,
  type RequestCreativeSetChangesResponse,
  RequestCreativeSetChangesResponseSchema,
  SaveBoardFolderContentsRequestSchema,
  type UpdateBoardIdeaRequest,
  UpdateBoardIdeaRequestSchema,
  type UpdateCreativeItemRequest,
  UpdateCreativeItemRequestSchema,
  type UploadMediaResponse,
  UploadMediaResponseSchema,
} from '@alias/contracts';

export class CreativesApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null = null, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'CreativesApiError';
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
  throw new CreativesApiError(response.status, code, message);
}

/** Whether staff already recorded an internal approval on this creative set version. */
export function isCreativeSetInternallyApproved(set: Pick<CreativeSetDto, 'approvals'>): boolean {
  return set.approvals.some(
    (entry) => entry.side === 'staff' && entry.decision === 'internal_approved',
  );
}

/** Orders creative set versions newest first by version number. */
export function orderCreativeSetsNewestFirst(sets: readonly CreativeSetDto[]): CreativeSetDto[] {
  return [...sets].sort((a, b) => b.version - a.version);
}

/** Fetches the staff-only paginated creative queue (`GET /api/v1/creative-queue`). */
export async function fetchCreativeQueue(
  query: Partial<CreativeQueueQuery> = {},
  fetchImpl: FetchFn = fetch,
): Promise<CreativeQueueResponse> {
  const parsed = CreativeQueueQuerySchema.parse(query);
  const params = new URLSearchParams({
    page: String(parsed.page),
    limit: String(parsed.limit),
  });
  if (parsed.waitingForStaff) params.set('waitingForStaff', 'true');
  const response = await fetchJson(
    `/api/v1/creative-queue?${params.toString()}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeQueueResponseSchema.parse(await response.json());
}

/** Returns the highest-numbered creative set version, or `null` when empty. */
export function latestCreativeSet(sets: readonly CreativeSetDto[]): CreativeSetDto | null {
  if (sets.length === 0) return null;
  return orderCreativeSetsNewestFirst(sets)[0] ?? null;
}

/** Returns the client change-request comment that triggered `currentVersion` (`version > 1`). */
export function answeredCreativeChangeRequest(
  sets: readonly CreativeSetDto[],
  currentVersion: Pick<CreativeSetDto, 'version'>,
): string | null {
  if (currentVersion.version <= 1) return null;
  const previous = orderCreativeSetsNewestFirst(sets).find(
    (candidate) => candidate.version < currentVersion.version,
  );
  const record = previous?.approvals.find(
    (entry) => entry.side === 'client' && entry.decision === 'changes_requested' && entry.comment,
  );
  return record?.comment ?? null;
}

// ── Creative Sets ───────────────────────────────────────────────────────────────────────────

export async function fetchCreativeSets(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ListCreativeSetsResponse> {
  const params = CreativeCampaignParamsSchema.parse({ id: organisationId, campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return ListCreativeSetsResponseSchema.parse(await response.json());
}

export async function generateCreativeSet(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeSetResponse> {
  const params = CreativeCampaignParamsSchema.parse({ id: organisationId, campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets/generate`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeSetResponseSchema.parse(await response.json());
}

export async function updateCreativeItem(
  organisationId: string,
  campaignId: string,
  setId: string,
  creativeId: string,
  input: UpdateCreativeItemRequest,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeSetResponse> {
  const params = CreativeItemParamsSchema.parse({
    id: organisationId,
    campaignId,
    setId,
    creativeId,
  });
  const body = UpdateCreativeItemRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets/${params.setId}/creatives/${params.creativeId}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeSetResponseSchema.parse(await response.json());
}

export async function regenerateCreativeItem(
  organisationId: string,
  campaignId: string,
  setId: string,
  creativeId: string,
  feedback?: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeSetResponse> {
  const params = CreativeItemParamsSchema.parse({
    id: organisationId,
    campaignId,
    setId,
    creativeId,
  });
  const body = RegenerateCreativeRequestSchema.parse(
    feedback && feedback.trim().length > 0 ? { feedback } : {},
  );
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets/${params.setId}/creatives/${params.creativeId}/regenerate`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeSetResponseSchema.parse(await response.json());
}

export async function internalApproveCreativeSet(
  organisationId: string,
  campaignId: string,
  setId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeSetResponse> {
  const params = CreativeSetParamsSchema.parse({ id: organisationId, campaignId, setId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets/${params.setId}/internal-approve`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeSetResponseSchema.parse(await response.json());
}

export async function approveCreativeSet(
  organisationId: string,
  campaignId: string,
  setId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeSetResponse> {
  const params = CreativeSetParamsSchema.parse({ id: organisationId, campaignId, setId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets/${params.setId}/approve`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeSetResponseSchema.parse(await response.json());
}

export async function requestCreativeSetChanges(
  organisationId: string,
  campaignId: string,
  setId: string,
  comment: string,
  fetchImpl: FetchFn = fetch,
): Promise<RequestCreativeSetChangesResponse> {
  const params = CreativeSetParamsSchema.parse({ id: organisationId, campaignId, setId });
  const body = RequestCreativeSetChangesRequestSchema.parse({ comment });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/creative-sets/${params.setId}/request-changes`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return RequestCreativeSetChangesResponseSchema.parse(await response.json());
}

// ── Creative Board (staff only) ─────────────────────────────────────────────────────────────

export async function fetchCreativeBoard(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function createBoardAsset(
  organisationId: string,
  input: { kind: BoardAssetKind; label: string; imageSrc: string; tag: BoardAssetTag },
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  const body = CreateBoardAssetRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/assets`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function deleteBoardAsset(
  organisationId: string,
  assetId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardAssetParamsSchema.parse({ id: organisationId, assetId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/assets/${params.assetId}`,
    { method: 'DELETE' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function createBoardIdea(
  organisationId: string,
  input: { name: string; productAssetId: string; backgroundAssetId: string; description?: string },
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  const body = CreateBoardIdeaRequestSchema.parse({
    ...input,
    description: input.description ?? '',
  });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/ideas`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function updateBoardIdea(
  organisationId: string,
  ideaId: string,
  input: UpdateBoardIdeaRequest,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardIdeaParamsSchema.parse({ id: organisationId, ideaId });
  const body = UpdateBoardIdeaRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/ideas/${params.ideaId}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function deleteBoardIdea(
  organisationId: string,
  ideaId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardIdeaParamsSchema.parse({ id: organisationId, ideaId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/ideas/${params.ideaId}`,
    { method: 'DELETE' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function reorderBoardIdeas(
  organisationId: string,
  orderedIds: readonly string[],
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  const body = ReorderIdsRequestSchema.parse({ orderedIds: [...orderedIds] });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/ideas/order`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function selectFinalIdea(
  organisationId: string,
  ideaId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardIdeaParamsSchema.parse({ id: organisationId, ideaId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/ideas/${params.ideaId}/select-final`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function createBoardFolder(
  organisationId: string,
  name: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  const body = CreateBoardFolderRequestSchema.parse({ name });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/folders`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function renameBoardFolder(
  organisationId: string,
  folderId: string,
  name: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardFolderParamsSchema.parse({ id: organisationId, folderId });
  const body = RenameBoardFolderRequestSchema.parse({ name });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/folders/${params.folderId}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function deleteBoardFolder(
  organisationId: string,
  folderId: string,
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardFolderParamsSchema.parse({ id: organisationId, folderId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/folders/${params.folderId}`,
    { method: 'DELETE' },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function reorderBoardFolders(
  organisationId: string,
  orderedIds: readonly string[],
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  const body = ReorderIdsRequestSchema.parse({ orderedIds: [...orderedIds] });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/folders/order`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

export async function saveBoardFolderContents(
  organisationId: string,
  folderId: string,
  input: {
    name?: string;
    products: readonly FolderAssetInput[];
    backgrounds: readonly FolderAssetInput[];
    textFiles: readonly FolderTextFileInput[];
  },
  fetchImpl: FetchFn = fetch,
): Promise<CreativeBoardResponse> {
  const params = BoardFolderParamsSchema.parse({ id: organisationId, folderId });
  const body = SaveBoardFolderContentsRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/creative-board/folders/${params.folderId}/contents`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) return throwApiError(response);
  return CreativeBoardResponseSchema.parse(await response.json());
}

/**
 * Uploads a JPEG, PNG, or WebP creative image (`POST /api/v1/organisations/{id}/media`) using
 * `XMLHttpRequest` so callers can display real byte-level upload progress.
 */
export function uploadCreativeMedia(
  organisationId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadMediaResponse> {
  const params = CreativeOrganisationParamsSchema.parse({ id: organisationId });
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/v1/organisations/${params.id}/media`);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onerror = () => {
      reject(new CreativesApiError(0, 'NETWORK_ERROR', 'Network error during upload'));
    };

    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(UploadMediaResponseSchema.parse(parsed));
        } catch {
          reject(new CreativesApiError(xhr.status, null, 'Unexpected upload response'));
        }
        return;
      }

      const errBody =
        parsed && typeof parsed === 'object' && 'error' in parsed
          ? (parsed.error as { code?: unknown; message?: unknown } | null)
          : null;
      reject(
        new CreativesApiError(
          xhr.status,
          typeof errBody?.code === 'string' ? errBody.code : null,
          typeof errBody?.message === 'string' ? errBody.message : undefined,
        ),
      );
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}
