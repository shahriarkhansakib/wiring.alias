import type { ApprovalRecord, ApprovalStatus, DemoState } from '@alias/contracts';
import { requireSignedIn } from './access';
import { shownToClient } from './approval';
import { latestVersion } from './records';

/**
 * Reading versioned outputs (brief, budget plan, creative set) for the signed-in persona.
 *
 * Staff see every version. A client sees only the versions staff approved for them (Q1): a
 * version in `draft` or `staff_review` is left out, so the screen shows its waiting state while an
 * earlier version stays readable.
 */
type Versioned = {
  runId: string;
  version: number;
  status: ApprovalStatus;
  approvals: ApprovalRecord[];
};

/** The run's versions the signed-in persona may see, oldest first. */
export function visibleVersions<T extends Versioned>(
  state: DemoState,
  all: readonly T[],
  runId: string,
): T[] {
  const persona = requireSignedIn(state);
  return all
    .filter((output) => output.runId === runId)
    .filter((output) => persona.role !== 'client' || shownToClient(output))
    .sort((a, b) => a.version - b.version);
}

/** The run's latest version, whoever may see it (for transitions). */
export function latestOf<T extends Versioned>(all: readonly T[], runId: string): T | null {
  return latestVersion(all.filter((output) => output.runId === runId));
}
