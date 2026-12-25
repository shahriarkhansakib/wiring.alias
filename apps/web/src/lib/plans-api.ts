import {
  ApprovePlanRequestSchema,
  type BudgetPlanDto,
  GeneratePlanRequestSchema,
  LatestPlanResponseSchema,
  type ListPlansResponse,
  ListPlansResponseSchema,
  PlanCampaignParamsSchema,
  PlanIdParamsSchema,
  type PlannerQueueQuery,
  PlannerQueueQuerySchema,
  type PlannerQueueResponse,
  PlannerQueueResponseSchema,
  PlanOrganisationParamsSchema,
  PlanResponseSchema,
  RequestPlanChangesRequestSchema,
  type RequestPlanChangesResponse,
  RequestPlanChangesResponseSchema,
} from '@alias/contracts';

export class PlansApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null = null, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'PlansApiError';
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

async function throwPlansApiError(response: Response): Promise<never> {
  const { code, message } = await readApiError(response);
  throw new PlansApiError(response.status, code, message);
}

/** Whether staff has already recorded an internal sign-off on this budget plan version. */
export function isPlanInternallyApproved(plan: Pick<BudgetPlanDto, 'staffApprovedAt'>): boolean {
  return plan.staffApprovedAt !== null;
}

/** Orders immutable budget plan versions newest first by version number. */
export function orderPlanVersionsNewestFirst(versions: readonly BudgetPlanDto[]): BudgetPlanDto[] {
  return [...versions].sort((a, b) => b.version - a.version);
}

/** Returns the highest-numbered plan version in `versions`, or `null` when empty. */
export function latestPlanVersion(versions: readonly BudgetPlanDto[]): BudgetPlanDto | null {
  if (versions.length === 0) return null;
  return orderPlanVersionsNewestFirst(versions)[0] ?? null;
}

/** Finds the client change-request comment that triggered `currentVersion` (`version > 1`). */
export function answeredPlanChangeRequestForVersion(
  versions: readonly BudgetPlanDto[],
  currentVersion: Pick<BudgetPlanDto, 'version'>,
): string | null {
  if (currentVersion.version <= 1) return null;
  const previous = versions.find((candidate) => candidate.version === currentVersion.version - 1);
  if (previous?.clientDecision === 'changes_requested' && previous.clientComment) {
    return previous.clientComment;
  }
  const latestRequested = orderPlanVersionsNewestFirst(versions).find(
    (candidate) =>
      candidate.version < currentVersion.version &&
      candidate.clientDecision === 'changes_requested' &&
      candidate.clientComment !== null,
  );
  return latestRequested?.clientComment ?? null;
}

/** Lists all visible budget plan versions for a campaign (oldest first per API contract). */
export async function fetchPlanVersions(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ListPlansResponse> {
  const params = PlanCampaignParamsSchema.parse({ id: organisationId, campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/plans?campaignId=${encodeURIComponent(params.campaignId)}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return ListPlansResponseSchema.parse(await response.json());
}

/** Fetches the latest visible budget plan for a campaign, or `null` when none exists yet. */
export async function fetchLatestPlan(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<BudgetPlanDto | null> {
  const params = PlanCampaignParamsSchema.parse({ id: organisationId, campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/campaigns/${params.campaignId}/plan`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return LatestPlanResponseSchema.parse(await response.json()).plan;
}

/**
 * Fetches one budget plan version by id. Returns `null` on 400/404 or non-UUID input so callers
 * can show missing/not-found states cleanly; throws `PlansApiError` on 403/5xx.
 */
export async function fetchPlanById(
  organisationId: string,
  planId: string,
  fetchImpl: FetchFn = fetch,
): Promise<BudgetPlanDto | null> {
  const parsed = PlanIdParamsSchema.safeParse({ id: organisationId, planId });
  if (!parsed.success) {
    return null;
  }
  const response = await fetchJson(
    `/api/v1/organisations/${parsed.data.id}/plans/${parsed.data.planId}`,
    undefined,
    fetchImpl,
  );
  if (response.status === 400 || response.status === 404) {
    return null;
  }
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return PlanResponseSchema.parse(await response.json()).plan;
}

/** Generates deterministic v1 budget plan in `staff_review` from approved brief (staff only). */
export async function generateCampaignPlan(
  organisationId: string,
  campaignId: string,
  fetchImpl: FetchFn = fetch,
): Promise<BudgetPlanDto> {
  const { id } = PlanOrganisationParamsSchema.parse({ id: organisationId });
  const body = GeneratePlanRequestSchema.parse({ campaignId });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/plans`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return PlanResponseSchema.parse(await response.json()).plan;
}

/** Approves a budget plan (staff internal sign-off, or staff send-to-client). */
export async function approvePlan(
  organisationId: string,
  planId: string,
  options: { internalOnly?: boolean } = {},
  fetchImpl: FetchFn = fetch,
): Promise<BudgetPlanDto> {
  const params = PlanIdParamsSchema.parse({ id: organisationId, planId });
  const body = ApprovePlanRequestSchema.parse(
    options.internalOnly !== undefined ? { internalOnly: options.internalOnly } : {},
  );
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/plans/${params.planId}/approve`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return PlanResponseSchema.parse(await response.json()).plan;
}

/** Fetches paginated campaigns awaiting budget planning or plan review (staff only, oldest first). */
export async function fetchPlannerQueue(
  options: Partial<PlannerQueueQuery> = {},
  fetchImpl: FetchFn = fetch,
): Promise<PlannerQueueResponse> {
  const query = PlannerQueueQuerySchema.parse(options);
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(query.limit),
  });
  if (query.waitingForStaff) params.set('waitingForStaff', 'true');
  const response = await fetchJson(
    `/api/v1/planner-queue?${params.toString()}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return PlannerQueueResponseSchema.parse(await response.json());
}

/** Records a client change request (`client_review` -> `changes_requested`) without returning hidden `staff_review` next version. */
export async function requestPlanChanges(
  organisationId: string,
  planId: string,
  input: { comment: string },
  fetchImpl: FetchFn = fetch,
): Promise<RequestPlanChangesResponse> {
  const params = PlanIdParamsSchema.parse({ id: organisationId, planId });
  const body = RequestPlanChangesRequestSchema.parse(input);
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/plans/${params.planId}/request-changes`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwPlansApiError(response);
  }
  return RequestPlanChangesResponseSchema.parse(await response.json());
}
