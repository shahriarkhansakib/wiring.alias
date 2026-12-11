import type {
  ApprovalSide,
  Brief,
  BudgetPlan,
  ClientOrganisation,
  DemoState,
  Run,
} from '@alias/contracts';
import { planContent } from '@/mocks/scripted-outputs';
import { canSeeOrganisation, isStaff, requireSide, requireSignedIn, requireStaff } from './access';
import { approveOnSide, clientRequestChanges, staffInternalApprove } from './approval';
import { DemoError } from './errors';
import { copy, nextId, replaceById, tick } from './records';
import { currentRunOf, requireRunAccess, withRunStage } from './runs';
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

/**
 * The client requests changes on the budget plan: closes the current version as
 * `changes_requested` with the comment and creates the next version in `staff_review` (D8).
 */
export function applyRequestPlanChanges(
  state: DemoState,
  input: { runId: string; comment: string },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, 'client', run.organisationId);
  const plan = latestOf(state.budgetPlans, run.id);
  if (!plan) throw new DemoError('not_found', `Run "${run.id}" has no budget plan yet.`);
  const { state: ticked, now } = tick(state);
  const closed = clientRequestChanges(plan, persona.id, input.comment, now, 'the budget plan');
  const nextVersion: BudgetPlan = {
    ...plan,
    ...structuredClone(planContent),
    id: nextId('budget-plan', ticked.budgetPlans),
    version: plan.version + 1,
    status: 'staff_review',
    approvals: [],
  };
  return { ...ticked, budgetPlans: [...replaceById(ticked.budgetPlans, closed), nextVersion] };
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

export function applyInternalApprovePlan(state: DemoState, input: { runId: string }): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, 'staff', run.organisationId);
  const plan = latestOf(state.budgetPlans, run.id);
  if (!plan) throw new DemoError('not_found', `Run "${run.id}" has no budget plan yet.`);
  const { state: ticked, now } = tick(state);
  const approved = staffInternalApprove(plan, persona.id, now, 'the budget plan');
  return { ...ticked, budgetPlans: replaceById(ticked.budgetPlans, approved) };
}

export async function internalApprovePlan(input: { runId: string }): Promise<void> {
  commit((state) => applyInternalApprovePlan(state, input));
}

export async function requestPlanChanges(input: { runId: string; comment: string }): Promise<void> {
  commit((state) => applyRequestPlanChanges(state, input));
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

/** One run in the AG-4 planner's queue: its client, its approved brief and its plan, if any. */
export type PlannerItem = {
  run: Run;
  organisation: ClientOrganisation;
  brief: Brief;
  plan: BudgetPlan | null;
};

/**
 * The planner's queue (`/admin/planner`): every current run at the plan stage of a client the
 * staff member may see, oldest run first. A run joins when the client approves its brief and
 * leaves when the client approves its plan (the run moves on to the creatives). Staff only.
 */
export async function listPlannerQueue(): Promise<PlannerItem[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  if (!isStaff(persona)) throw new DemoError('forbidden', 'Only Alias staff use the planner.');
  const items: PlannerItem[] = [];
  for (const organisation of state.organisations) {
    if (!canSeeOrganisation(state, persona, organisation.id)) continue;
    const run = currentRunOf(state, organisation.id);
    if (run?.stage !== 'plan') continue;
    const brief = latestOf(state.briefs, run.id);
    if (!brief) continue;
    items.push({ run, organisation, brief, plan: latestOf(state.budgetPlans, run.id) });
  }
  items.sort((a, b) => Date.parse(a.run.startedAt) - Date.parse(b.run.startedAt));
  return copy(items);
}
