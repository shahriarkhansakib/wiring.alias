import type {
  ApprovalStatus,
  CampaignStatus,
  ConversationState,
  DemoState,
  MetaConnection,
  Run,
  RunStage,
} from '@alias/contracts';
import { requireClientMember, requireOrganisationAccess } from './access';
import { DemoError } from './errors';
import { metaConnectionOf } from './meta';
import { copy, findById, nextId, replaceById, tick } from './records';
import * as store from './store';
import { latestOf } from './versions';

/**
 * Runs: one cycle of brief → plan → creatives → campaign → insights for one client (D3). The
 * current run of an organisation is the one with the highest `number`.
 */

/** The organisation's runs, by number. */
function runsOf(state: DemoState, organisationId: string): Run[] {
  return state.runs
    .filter((run) => run.organisationId === organisationId)
    .sort((a, b) => a.number - b.number);
}

/** The organisation's current run, or `null` when it has none. */
export function currentRunOf(state: DemoState, organisationId: string): Run | null {
  return runsOf(state, organisationId).at(-1) ?? null;
}

/** The run, checked to exist and to be visible to the signed-in persona. */
export function requireRunAccess(state: DemoState, runId: string): Run {
  const run = findById(state.runs, runId, 'run');
  requireOrganisationAccess(state, run.organisationId);
  return run;
}

/** The state with the run moved to `stage`. */
export function withRunStage(state: DemoState, run: Run, stage: RunStage): DemoState {
  return { ...state, runs: replaceById(state.runs, { ...run, stage }) };
}

/** A run by id, or `null`. Throws `forbidden` for another organisation's run. */
export async function getRun(runId: string): Promise<Run | null> {
  const state = store.readState();
  if (!state.runs.some((run) => run.id === runId)) return null;
  return copy(requireRunAccess(state, runId));
}

/** The organisation's current run (D3), or `null` when it has none yet. */
export async function getCurrentRun(organisationId: string): Promise<Run | null> {
  const state = store.readState();
  requireOrganisationAccess(state, organisationId);
  return copy(currentRunOf(state, organisationId));
}

/** Every run of the organisation, oldest first (`/app/history`). */
export async function listRuns(organisationId: string): Promise<Run[]> {
  const state = store.readState();
  requireOrganisationAccess(state, organisationId);
  return copy(runsOf(state, organisationId));
}

export type LifecycleStageStatus = 'done' | 'current' | 'pending';

export type LifecycleStage =
  | {
      stage: 'intake';
      status: LifecycleStageStatus;
      conversationState: ConversationState | null;
    }
  | {
      stage: 'brief' | 'plan' | 'creatives';
      status: LifecycleStageStatus;
      version: number | null;
      approvalStatus: ApprovalStatus | null;
    }
  | {
      stage: 'publishing';
      status: LifecycleStageStatus;
      metaStatus: MetaConnection['status'];
    }
  | {
      stage: 'live';
      status: LifecycleStageStatus;
      campaignName: string | null;
      campaignStatus: CampaignStatus | null;
    }
  | {
      stage: 'results';
      status: LifecycleStageStatus;
      hasInsight: boolean;
    };

export type RunLifecycle = {
  run: Run;
  stages: LifecycleStage[];
};

/**
 * Derives the 7-stage lifecycle for the organisation's latest run, or `null` when it has none.
 * Pure: checks no access (see `getRunLifecycle`).
 */
export function runLifecycleOf(state: DemoState, organisationId: string): RunLifecycle | null {
  const run = currentRunOf(state, organisationId);
  if (!run) return null;

  const conversation =
    state.conversations.find((c) => c.runId === run.id) ??
    state.conversations.find((c) => c.organisationId === organisationId) ??
    null;
  const brief = latestOf(state.briefs, run.id);
  const plan = latestOf(state.budgetPlans, run.id);
  const creativeSet = latestOf(state.creativeSets, run.id);
  const meta = metaConnectionOf(state, organisationId);
  const campaign = state.campaigns.find((c) => c.runId === run.id) ?? null;
  const hasInsight =
    campaign !== null && state.insights.some((insight) => insight.campaignId === campaign.id);

  const stages: LifecycleStage[] = [
    {
      stage: 'intake',
      status: run.stage === 'intake' ? 'current' : 'done',
      conversationState: conversation?.state ?? null,
    },
    {
      stage: 'brief',
      status: brief?.status === 'approved' ? 'done' : run.stage === 'brief' ? 'current' : 'pending',
      version: brief?.version ?? null,
      approvalStatus: brief?.status ?? null,
    },
    {
      stage: 'plan',
      status: plan?.status === 'approved' ? 'done' : run.stage === 'plan' ? 'current' : 'pending',
      version: plan?.version ?? null,
      approvalStatus: plan?.status ?? null,
    },
    {
      stage: 'creatives',
      status:
        creativeSet?.status === 'approved'
          ? 'done'
          : run.stage === 'creatives'
            ? 'current'
            : 'pending',
      version: creativeSet?.version ?? null,
      approvalStatus: creativeSet?.status ?? null,
    },
    {
      stage: 'publishing',
      status: campaign !== null ? 'done' : run.stage === 'publishing' ? 'current' : 'pending',
      metaStatus: meta.status,
    },
    {
      stage: 'live',
      status: run.stage === 'results' ? 'done' : run.stage === 'live' ? 'current' : 'pending',
      campaignName: campaign?.name ?? null,
      campaignStatus: campaign?.status ?? null,
    },
    {
      stage: 'results',
      status:
        run.stage === 'results' && hasInsight
          ? 'done'
          : run.stage === 'results'
            ? 'current'
            : 'pending',
      hasInsight,
    },
  ];

  return { run, stages };
}

/** The organisation's latest run lifecycle (D2 access checked), or `null` when it has no run. */
export async function getRunLifecycle(organisationId: string): Promise<RunLifecycle | null> {
  const state = store.readState();
  requireOrganisationAccess(state, organisationId);
  return copy(runLifecycleOf(state, organisationId));
}

/** Starts the next campaign run (`intake`) once the current run has finished (`results`). */
export function applyStartNextRun(state: DemoState, input: { organisationId: string }): DemoState {
  requireClientMember(state, input.organisationId);
  const current = currentRunOf(state, input.organisationId);
  if (current?.stage !== 'results') {
    throw new DemoError(
      'invalid_transition',
      'A new campaign run can start only after the current run has results.',
    );
  }
  const { state: ticked, now } = tick(state);
  const nextRun: Run = {
    id: nextId('run', ticked.runs),
    organisationId: input.organisationId,
    number: current.number + 1,
    stage: 'intake',
    startedAt: now,
  };
  return { ...ticked, runs: [...ticked.runs, nextRun] };
}

export async function startNextRun(input: { organisationId: string }): Promise<void> {
  store.commit((state) => applyStartNextRun(state, input));
}
