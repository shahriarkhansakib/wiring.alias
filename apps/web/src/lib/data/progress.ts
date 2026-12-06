import type { ApprovalStatus, DemoState } from '@alias/contracts';
import { requireOrganisationAccess } from './access';
import { DemoError } from './errors';
import { isMetaConnected } from './meta';
import { copy } from './records';
import { currentRunOf } from './runs';
import { readState } from './store';
import { latestOf } from './versions';

/**
 * Where the client's current run is, for Home (`/app`): the `Stepper`'s current step (D13) and
 * the **one** thing waiting for the client. The rules live here, not in the page, so they are
 * tested on every checkpoint and move with the data layer to a real API.
 */

/** The client's Stepper steps (D13), in order. */
export const PROGRESS_STEPS = [
  'chat',
  'brief',
  'plan',
  'creatives',
  'connect_meta',
  'live',
  'results',
] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number];

/** An output the client approves. */
export type ReviewedOutput = 'brief' | 'plan' | 'creatives';

/** The one next action Home shows. The page turns each kind into text and (at most) one link. */
export type NextAction =
  /** No run yet, and a conversation to continue: "Go to chat". */
  | { kind: 'chat' }
  /** No run and no conversation yet: nothing to do (starting one as a client is Later). */
  | { kind: 'no_conversation' }
  /** Staff are preparing the output (Q1: the client never sees it before staff approve). */
  | { kind: 'preparing'; output: ReviewedOutput }
  /**
   * The output waits for the client's approval. `status` is always `client_review` today; it is
   * there for Home's `ApprovalStatusBadge`, so the badge never guesses.
   */
  | { kind: 'review'; output: ReviewedOutput; status: ApprovalStatus }
  /** The creatives are approved; Meta must be connected before publishing (D9). */
  | { kind: 'connect_meta' }
  /** Meta is connected; staff are publishing. */
  | { kind: 'publishing' }
  | { kind: 'live'; campaignId: string }
  | { kind: 'results'; campaignId: string };

export type RunProgress = {
  /** The current run, or `null` before the first one. */
  runId: string | null;
  step: ProgressStep;
  nextAction: NextAction;
};

/** The latest version of an output: waiting for the client, or still with staff. */
function reviewOrPreparing(
  output: ReviewedOutput,
  latest: { status: ApprovalStatus } | null,
): NextAction {
  if (latest?.status === 'client_review') return { kind: 'review', output, status: latest.status };
  // No version yet, `draft`, `staff_review`, or `changes_requested` (the next version is coming).
  return { kind: 'preparing', output };
}

function campaignIdOf(state: DemoState, runId: string): string {
  const campaign = state.campaigns.find((candidate) => candidate.runId === runId);
  if (!campaign) throw new DemoError('not_found', `Run "${runId}" is live but has no campaign.`);
  return campaign.id;
}

/** The progress of the organisation's current run. Pure: checks no access (see `getRunProgress`). */
export function progressOf(state: DemoState, organisationId: string): RunProgress {
  const run = currentRunOf(state, organisationId);
  if (!run) {
    const hasConversation = state.conversations.some((c) => c.organisationId === organisationId);
    return {
      runId: null,
      step: 'chat',
      nextAction: hasConversation ? { kind: 'chat' } : { kind: 'no_conversation' },
    };
  }

  const at = (step: ProgressStep, nextAction: NextAction): RunProgress => ({
    runId: run.id,
    step,
    nextAction,
  });

  switch (run.stage) {
    case 'intake':
      return at('chat', { kind: 'chat' });
    case 'brief':
      return at('brief', reviewOrPreparing('brief', latestOf(state.briefs, run.id)));
    case 'plan':
      return at('plan', reviewOrPreparing('plan', latestOf(state.budgetPlans, run.id)));
    case 'creatives':
      return at('creatives', reviewOrPreparing('creatives', latestOf(state.creativeSets, run.id)));
    case 'publishing':
      return isMetaConnected(state, organisationId)
        ? at('live', { kind: 'publishing' })
        : at('connect_meta', { kind: 'connect_meta' });
    case 'live':
      return at('live', { kind: 'live', campaignId: campaignIdOf(state, run.id) });
    case 'results':
      return at('results', { kind: 'results', campaignId: campaignIdOf(state, run.id) });
  }
}

/** Home's progress for the organisation. Throws `forbidden` / `not_found` like every read. */
export async function getRunProgress(organisationId: string): Promise<RunProgress> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(progressOf(state, organisationId));
}
