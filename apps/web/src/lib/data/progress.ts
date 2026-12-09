import type { ApprovalStatus, BdtAmount, ClientOrganisation, DemoState } from '@alias/contracts';
import { canSeeOrganisation, requireOrganisationAccess, requireSignedIn } from './access';
import { DemoError } from './errors';
import { isMetaConnected, metaConnectionOf } from './meta';
import { copy, findById } from './records';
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

export type StepIndicator = 'attention' | 'complete' | 'waiting';

export type ClientShellStatus = {
  organisationName: string;
  runNumber: number | null;
  progress: RunProgress;
  hasCampaign: boolean;
  hasStaffReply: boolean;
  campaignSteps: Record<'brief' | 'plan' | 'creatives' | 'campaigns', StepIndicator>;
};

function outputIndicator(latest: { status: ApprovalStatus } | null): StepIndicator {
  if (latest?.status === 'approved') return 'complete';
  if (latest?.status === 'client_review') return 'attention';
  return 'waiting';
}

/** Shell status for the selected workspace: badges, sidebar indicators, and active run context. */
export async function getClientShellStatus(organisationId: string): Promise<ClientShellStatus> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  const organisation = findById(state.organisations, organisationId, 'organisation');
  const run = currentRunOf(state, organisationId);
  const progress = progressOf(state, organisationId);
  const hasCampaign = state.campaigns.some((c) => c.organisationId === organisationId);
  const conversation = state.conversations.find((c) => c.organisationId === organisationId);
  const latestNonSystem = conversation
    ? state.messages
        .filter((m) => m.conversationId === conversation.id && m.author !== 'system')
        .at(-1)
    : undefined;

  return copy({
    organisationName: organisation.name,
    runNumber: run?.number ?? null,
    progress,
    hasCampaign,
    hasStaffReply: latestNonSystem?.author === 'staff',
    campaignSteps: {
      brief: run ? outputIndicator(latestOf(state.briefs, run.id)) : 'waiting',
      plan: run ? outputIndicator(latestOf(state.budgetPlans, run.id)) : 'waiting',
      creatives: run ? outputIndicator(latestOf(state.creativeSets, run.id)) : 'waiting',
      campaigns: hasCampaign ? 'complete' : 'waiting',
    },
  });
}

export type WorkspaceSummary = {
  organisation: ClientOrganisation;
  hasRun: boolean;
  step: ProgressStep;
};

/** Every client workspace visible to the signed-in user along with its current run step. */
export async function listWorkspaceSummaries(): Promise<WorkspaceSummary[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  const visible = state.organisations.filter((org) => canSeeOrganisation(state, persona, org.id));
  return copy(
    visible.map((organisation) => {
      const progress = progressOf(state, organisation.id);
      return {
        organisation,
        hasRun: progress.runId !== null,
        step: progress.step,
      };
    }),
  );
}

export type HomeActivityKind =
  | 'brief_approved'
  | 'plan_approved'
  | 'creatives_approved'
  | 'meta_connected'
  | 'campaign_published'
  | 'results_recorded';

export type HomeActivityItem = {
  kind: HomeActivityKind;
  at: string;
};

export type HomeRunSnapshot = {
  runNumber: number;
  budget: BdtAmount | null;
  durationDays: number | null;
  metaConnected: boolean;
  briefApproved: boolean;
  planApproved: boolean;
  creativesApproved: boolean;
  campaignId: string | null;
};

export type HomeOverviewData = {
  progress: RunProgress;
  snapshot: HomeRunSnapshot | null;
  activity: HomeActivityItem[];
};

/** Full client Home data: progress, optional current run snapshot, and recent activity. */
export async function getHomeOverview(organisationId: string): Promise<HomeOverviewData> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  const progress = progressOf(state, organisationId);
  const run = currentRunOf(state, organisationId);
  if (!run) {
    return copy({ progress, snapshot: null, activity: [] });
  }

  const brief = latestOf(state.briefs, run.id);
  const plan = latestOf(state.budgetPlans, run.id);
  const creatives = latestOf(state.creativeSets, run.id);
  const campaign = state.campaigns.find((c) => c.runId === run.id) ?? null;
  const insight = campaign
    ? (state.insights.find((i) => i.campaignId === campaign.id) ?? null)
    : null;
  const meta = metaConnectionOf(state, organisationId);

  const activity: HomeActivityItem[] = [];
  const clientApprovalAt = (
    approvals: { side: string; decision: string; at: string }[] | undefined,
  ) => approvals?.filter((a) => a.side === 'client' && a.decision === 'approved').at(-1)?.at;

  const briefAt = clientApprovalAt(brief?.approvals);
  if (briefAt) activity.push({ kind: 'brief_approved', at: briefAt });
  const planAt = clientApprovalAt(plan?.approvals);
  if (planAt) activity.push({ kind: 'plan_approved', at: planAt });
  const creativesAt = clientApprovalAt(creatives?.approvals);
  if (creativesAt) activity.push({ kind: 'creatives_approved', at: creativesAt });
  if (meta.status === 'connected') {
    activity.push({ kind: 'meta_connected', at: meta.connectedAt });
  }
  if (campaign) {
    activity.push({ kind: 'campaign_published', at: campaign.publishedAt });
  }
  if (insight) {
    activity.push({ kind: 'results_recorded', at: insight.createdAt });
  }
  activity.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return copy({
    progress,
    snapshot: {
      runNumber: run.number,
      budget: plan?.total ?? brief?.budget ?? null,
      durationDays: plan?.durationDays ?? brief?.durationDays ?? null,
      metaConnected: meta.status === 'connected',
      briefApproved: brief?.status === 'approved',
      planApproved: plan?.status === 'approved',
      creativesApproved: creatives?.status === 'approved',
      campaignId: campaign?.id ?? null,
    },
    activity: activity.slice(0, 4),
  });
}
