import {
  type ListPlatformAdminsResponse,
  ListPlatformAdminsResponseSchema,
  type PlatformAdminItem,
} from '@alias/contracts';

export class PlatformAdminsApiError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'PlatformAdminsApiError';
    this.status = status;
  }
}

type FetchFn = typeof fetch;

/** Fetches the real platform administrator roster (`GET /api/v1/platform/admins`). */
export async function fetchPlatformAdmins(
  fetchImpl: FetchFn = fetch,
): Promise<PlatformAdminItem[]> {
  const response = await fetchImpl('/api/v1/platform/admins', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new PlatformAdminsApiError(response.status);
  }
  const parsed: ListPlatformAdminsResponse = ListPlatformAdminsResponseSchema.parse(
    await response.json(),
  );
  return parsed.admins;
}
