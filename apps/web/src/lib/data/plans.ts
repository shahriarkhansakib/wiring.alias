import type { ApprovalSide, BudgetPlan, DemoState } from '@alias/contracts';
import { planContent } from '@/mocks/scripted-outputs';
import { requireSide, requireStaff } from './access';
import { approveOnSide } from './approval';
import { DemoError } from './errors';
import { copy, nextId, replaceById, tick } from './records';
import { requireRunAccess, withRunStage } from './runs';
import { simulateWork } from './simulate-work';
import { commit, readState } from './store';
import { latestOf, visibleVersions } from './versions';

/**
 * The budget plan of a run, written by the AG-4 planner once the brief is approved. Approve-only
 * in the skeleton; request changes is Later (D6).
 */

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

/** Staff generate the plan for an approved brief: plan v1, straight to `staff_review` (D8). */
export function applyGeneratePlan(state: DemoState, input: { runId: string }): DemoState {
  const run = requireRunAccess(state, input.runId);
  requireStaff(state, run.organisationId);
  const brief = latestOf(state.briefs, run.id);
  if (brief?.status !== 'approved') {
    throw new DemoError(
      'invalid_transition',
      'Generate the plan only after the client approves the brief.',
    );
  }
  if (latestOf(state.budgetPlans, run.id)) {
    throw new DemoError('invalid_transition', 'This run already has a budget plan.');
  }
  const { state: ticked } = tick(state);
  const plan: BudgetPlan = {
    id: nextId('budget-plan', ticked.budgetPlans),
    runId: run.id,
    version: 1,
    status: 'staff_review',
    approvals: [],
    ...structuredClone(planContent),
  };
  return { ...ticked, budgetPlans: [...ticked.budgetPlans, plan] };
}

/** Approves the plan on one side. The client's approval moves the run on to the creatives. */
export function applyApprovePlan(
  state: DemoState,
  input: { runId: string; side: ApprovalSide },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, input.side, run.organisationId);
  const plan = latestOf(state.budgetPlans, run.id);
  if (!plan) throw new DemoError('not_found', `Run "${run.id}" has no budget plan yet.`);
  const { state: ticked, now } = tick(state);
  const approved = approveOnSide(plan, input.side, persona.id, now, 'the budget plan');
  const next = { ...ticked, budgetPlans: replaceById(ticked.budgetPlans, approved) };
  return approved.status === 'approved' ? withRunStage(next, run, 'creatives') : next;
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

/** "Generating…" with the shared delay, then the plan. Checks the rules before waiting. */
export async function generatePlan(input: { runId: string }): Promise<void> {
  applyGeneratePlan(readState(), input);
  await simulateWork('generate');
  commit((state) => applyGeneratePlan(state, input));
}

export async function approvePlan(input: { runId: string; side: ApprovalSide }): Promise<void> {
  commit((state) => applyApprovePlan(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

/** The run's current plan as the signed-in persona may see it (Q1 for clients), or `null`. */
export async function getPlan(runId: string): Promise<BudgetPlan | null> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.budgetPlans, runId).at(-1) ?? null);
}

/** Every version of the run's plan the signed-in persona may see, oldest first. */
export async function getPlanVersions(runId: string): Promise<BudgetPlan[]> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.budgetPlans, runId));
}
