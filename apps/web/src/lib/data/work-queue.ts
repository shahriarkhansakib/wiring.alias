import type { DemoState, Persona } from '@alias/contracts';
import { canSeeOrganisation, isStaff, requireSignedIn } from './access';
import { DemoError } from './errors';
import { isMetaConnected } from './meta';
import { copy } from './records';
import { currentRunOf } from './runs';
import { readState } from './store';
import { latestOf } from './versions';

/**
 * What is waiting for Alias staff, for the admin dashboard (`/admin`): one count per card, over
 * the clients the staff member may see (D2). The rules live here, not in the page, so they are
 * tested on every checkpoint.
 */

export type StaffWorkScope = 'all' | 'mine';

export type StaffWorkOptions = {
  /** `'all'` (default) counts every visible client; `'mine'` counts only assigned clients. */
  scope?: StaffWorkScope;
};

export type StaffWork = {
  /**
   * Conversations in `waiting_for_staff` of the staff member's clients. A visitor's intake has no
   * client yet and is always `ai_handling` (nothing moves an intake to waiting), so it never counts.
   */
  chatsWaiting: number;
  /** Current runs whose latest brief is in `staff_review`. */
  briefsToReview: number;
  /**
   * The brief waiting for staff whose run started first, for the card's link (D4: there is no
   * briefs list), the same order as the planner's queue.
   */
  firstBriefToReviewId: string | null;
  /** Brief approved and no plan yet, or the latest plan in `staff_review`. */
  plansToWork: number;
  /** Plan approved and no creative set yet, or the latest set in `staff_review`. */
  creativesToWork: number;
  /** Creatives approved, Meta connected and no campaign yet. */
  readyToPublish: number;
};

/** The staff member's work across their clients. Pure: checks no access (see `getStaffWork`). */
export function staffWorkOf(
  state: DemoState,
  persona: Persona,
  options?: StaffWorkOptions,
): StaffWork {
  const scope = options?.scope ?? 'all';
  if (scope !== 'all' && scope !== 'mine') {
    throw new DemoError('invalid_input', `Unknown work-queue scope "${String(scope)}".`);
  }

  const visible = (organisationId: string | null) => {
    if (organisationId === null || !canSeeOrganisation(state, persona, organisationId)) {
      return false;
    }
    if (scope === 'mine') {
      const organisation = state.organisations.find((candidate) => candidate.id === organisationId);
      return organisation?.assignedStaffIds.includes(persona.id) ?? false;
    }
    return true;
  };

  const work: StaffWork = {
    chatsWaiting: state.conversations.filter(
      (c) => c.state === 'waiting_for_staff' && visible(c.organisationId),
    ).length,
    briefsToReview: 0,
    firstBriefToReviewId: null,
    plansToWork: 0,
    creativesToWork: 0,
    readyToPublish: 0,
  };

  let firstBriefRunStart = Number.POSITIVE_INFINITY;
  for (const organisation of state.organisations) {
    if (!visible(organisation.id)) continue;
    const run = currentRunOf(state, organisation.id);
    if (!run) continue;
    const brief = latestOf(state.briefs, run.id);
    const plan = latestOf(state.budgetPlans, run.id);
    const creativeSet = latestOf(state.creativeSets, run.id);
    const hasCampaign = state.campaigns.some((campaign) => campaign.runId === run.id);

    if (brief?.status === 'staff_review') {
      work.briefsToReview += 1;
      const runStart = Date.parse(run.startedAt);
      if (runStart < firstBriefRunStart) {
        firstBriefRunStart = runStart;
        work.firstBriefToReviewId = brief.id;
      }
    }
    if ((brief?.status === 'approved' && !plan) || plan?.status === 'staff_review') {
      work.plansToWork += 1;
    }
    if ((plan?.status === 'approved' && !creativeSet) || creativeSet?.status === 'staff_review') {
      work.creativesToWork += 1;
    }
    if (
      creativeSet?.status === 'approved' &&
      !hasCampaign &&
      isMetaConnected(state, organisation.id)
    ) {
      work.readyToPublish += 1;
    }
  }
  return work;
}

/** The dashboard's counts for the signed-in staff member. Clients get `forbidden`. */
export async function getStaffWork(options?: StaffWorkOptions): Promise<StaffWork> {
  const state = readState();
  const persona = requireSignedIn(state);
  if (!isStaff(persona)) throw new DemoError('forbidden', 'Only Alias staff have a work queue.');
  return copy(staffWorkOf(state, persona, options));
}
