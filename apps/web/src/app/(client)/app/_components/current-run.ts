import type { Run } from '@alias/contracts';
import { getCurrentRun } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';

/** The selected workspace and its current run (D3), as the client screens read them. */
export type CurrentRun = { organisationId: string; run: Run | null };

/**
 * The selected workspace's current run, or `null` before the session has a workspace. A client
 * always has one (the session picks their first organisation), so `null` is only the moment
 * before the session is read: the screens show their loading state.
 */
export async function readCurrentRun(): Promise<CurrentRun | null> {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return {
    organisationId: selectedOrganisationId,
    run: await getCurrentRun(selectedOrganisationId),
  };
}
