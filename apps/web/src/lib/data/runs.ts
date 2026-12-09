import type { DemoState, Run, RunStage } from '@alias/contracts';
import { requireClientMember, requireOrganisationAccess } from './access';
import { DemoError } from './errors';
import { copy, findById, nextId, replaceById, tick } from './records';
import { commit, readState } from './store';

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
  const state = readState();
  if (!state.runs.some((run) => run.id === runId)) return null;
  return copy(requireRunAccess(state, runId));
}

/** The organisation's current run (D3), or `null` when it has none yet. */
export async function getCurrentRun(organisationId: string): Promise<Run | null> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(currentRunOf(state, organisationId));
}

/** Every run of the organisation, oldest first (`/app/history`). */
export async function listRuns(organisationId: string): Promise<Run[]> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(runsOf(state, organisationId));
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
  commit((state) => applyStartNextRun(state, input));
}
