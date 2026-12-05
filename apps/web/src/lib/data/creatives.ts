import type { ApprovalSide, CreativeSet, DemoState } from '@alias/contracts';
import { creativeContents } from '@/mocks/scripted-outputs';
import { requireSide, requireStaff } from './access';
import { approveOnSide } from './approval';
import { DemoError } from './errors';
import { copy, nextId, replaceById, tick } from './records';
import { requireRunAccess, withRunStage } from './runs';
import { simulateWork } from './simulate-work';
import { commit, readState } from './store';
import { latestOf, visibleVersions } from './versions';

/**
 * The creative set of a run, made by the creative studio once the plan is approved. Approved as
 * one set ("Approve all"); per-creative review and request changes are Later.
 */

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

/** Staff generate the creatives for an approved plan: set v1, straight to `staff_review` (D8). */
export function applyGenerateCreatives(state: DemoState, input: { runId: string }): DemoState {
  const run = requireRunAccess(state, input.runId);
  requireStaff(state, run.organisationId);
  const plan = latestOf(state.budgetPlans, run.id);
  if (plan?.status !== 'approved') {
    throw new DemoError(
      'invalid_transition',
      'Generate the creatives only after the client approves the budget plan.',
    );
  }
  if (latestOf(state.creativeSets, run.id)) {
    throw new DemoError('invalid_transition', 'This run already has a creative set.');
  }
  const { state: ticked } = tick(state);
  const setId = nextId('creative-set', ticked.creativeSets);
  const set: CreativeSet = {
    id: setId,
    runId: run.id,
    version: 1,
    status: 'staff_review',
    approvals: [],
    creatives: creativeContents.map((content, index) => ({
      id: `${setId}-creative-${index + 1}`,
      ...structuredClone(content),
    })),
  };
  return { ...ticked, creativeSets: [...ticked.creativeSets, set] };
}

/**
 * Approves the set on one side. The client's approval moves the run on to publishing, where Home
 * asks the client to connect Meta (D9).
 */
export function applyApproveCreatives(
  state: DemoState,
  input: { runId: string; side: ApprovalSide },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, input.side, run.organisationId);
  const set = latestOf(state.creativeSets, run.id);
  if (!set) throw new DemoError('not_found', `Run "${run.id}" has no creatives yet.`);
  const { state: ticked, now } = tick(state);
  const approved = approveOnSide(set, input.side, persona.id, now, 'the creative set');
  const next = { ...ticked, creativeSets: replaceById(ticked.creativeSets, approved) };
  return approved.status === 'approved' ? withRunStage(next, run, 'publishing') : next;
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

/** "Generating…" with the shared delay, then the set. Checks the rules before waiting. */
export async function generateCreatives(input: { runId: string }): Promise<void> {
  applyGenerateCreatives(readState(), input);
  await simulateWork('generate');
  commit((state) => applyGenerateCreatives(state, input));
}

export async function approveCreatives(input: {
  runId: string;
  side: ApprovalSide;
}): Promise<void> {
  commit((state) => applyApproveCreatives(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

/** The run's current creative set as the signed-in persona may see it (Q1), or `null`. */
export async function getCreativeSet(runId: string): Promise<CreativeSet | null> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.creativeSets, runId).at(-1) ?? null);
}
