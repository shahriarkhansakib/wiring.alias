import type { ApprovalRecord, ApprovalSide, Brief, DemoState } from '@alias/contracts';
import { briefV2, knowledgeAfterBriefApproved } from '@/mocks/scripted-outputs';
import { requireSide } from './access';
import { approveOnSide, clientRequestChanges, staffInternalApprove } from './approval';
import { DemoError } from './errors';
import { addKnowledgeFacts } from './knowledge';
import { copy, findById, nextId, replaceById, tick } from './records';
import { requireRunAccess, withRunStage } from './runs';
import { commit, readState } from './store';
import { latestOf, visibleVersions } from './versions';

/**
 * The brief of a run: approved by staff, then the client. The client can request changes with a
 * comment, which closes that version and starts the next (D6, brief only in the skeleton).
 */

function requireLatestBrief(state: DemoState, runId: string): Brief {
  const brief = latestOf(state.briefs, runId);
  if (!brief) throw new DemoError('not_found', `Run "${runId}" has no brief yet.`);
  return brief;
}

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

/**
 * Approves the current brief on one side: staff (`staff_review → client_review`) or the client
 * (`client_review → approved`). The client's approval moves the run on to the plan.
 */
export function applyApproveBrief(
  state: DemoState,
  input: { runId: string; side: ApprovalSide },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, input.side, run.organisationId);
  const brief = requireLatestBrief(state, run.id);
  const { state: ticked, now } = tick(state);
  const approved = approveOnSide(brief, input.side, persona.id, now, 'the brief');
  const next = { ...ticked, briefs: replaceById(ticked.briefs, approved) };
  if (approved.status !== 'approved') return next;
  return addKnowledgeFacts(
    withRunStage(next, run, 'plan'),
    run.organisationId,
    knowledgeAfterBriefApproved,
  );
}

/**
 * The client requests changes (D6): the current version becomes `changes_requested` with the
 * comment, and the scripted AI writes the next version, which goes straight to `staff_review`
 * (D8). The new version's content is always the fixture's v2, whatever the comment says.
 */
export function applyRequestBriefChanges(
  state: DemoState,
  input: { runId: string; comment: string },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, 'client', run.organisationId);
  const brief = requireLatestBrief(state, run.id);
  const { state: ticked, now } = tick(state);
  const closed = clientRequestChanges(brief, persona.id, input.comment, now, 'the brief');
  const nextVersion: Brief = {
    ...brief,
    ...structuredClone(briefV2),
    id: nextId('brief', ticked.briefs),
    version: brief.version + 1,
    status: 'staff_review',
    approvals: [],
  };
  return { ...ticked, briefs: [...replaceById(ticked.briefs, closed), nextVersion] };
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

export async function approveBrief(input: { runId: string; side: ApprovalSide }): Promise<void> {
  commit((state) => applyApproveBrief(state, input));
}

export function applyInternalApproveBrief(state: DemoState, input: { runId: string }): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, 'staff', run.organisationId);
  const brief = requireLatestBrief(state, run.id);
  const { state: ticked, now } = tick(state);
  const approved = staffInternalApprove(brief, persona.id, now, 'the brief');
  return { ...ticked, briefs: replaceById(ticked.briefs, approved) };
}

export async function internalApproveBrief(input: { runId: string }): Promise<void> {
  commit((state) => applyInternalApproveBrief(state, input));
}

export async function requestBriefChanges(input: {
  runId: string;
  comment: string;
}): Promise<void> {
  commit((state) => applyRequestBriefChanges(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

/**
 * The run's current brief as the signed-in persona may see it, or `null`. For a client that is the
 * latest version staff approved (Q1): when it is `changes_requested`, the next version is being
 * prepared and the screen shows its waiting state.
 */
export async function getBrief(runId: string): Promise<Brief | null> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.briefs, runId).at(-1) ?? null);
}

/** Every version of the run's brief the signed-in persona may see, oldest first. */
export async function getBriefVersions(runId: string): Promise<Brief[]> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.briefs, runId));
}

/** One brief version by its id (`/admin/briefs/[id]`), or `null`. */
export async function getBriefById(briefId: string): Promise<Brief | null> {
  const state = readState();
  if (!state.briefs.some((brief) => brief.id === briefId)) return null;
  const brief = findById(state.briefs, briefId, 'brief');
  requireRunAccess(state, brief.runId);
  const visible = visibleVersions(state, state.briefs, brief.runId).some((v) => v.id === briefId);
  return visible ? copy(brief) : null;
}

/**
 * The client's change request this brief version answers (D6): the `changes_requested` record on
 * the version before it. `null` for v1, for a version that answers none, or an unknown id.
 */
export async function getAnsweredChangeRequest(briefId: string): Promise<ApprovalRecord | null> {
  const brief = await getBriefById(briefId);
  if (!brief) return null;
  const state = readState();
  const previous = visibleVersions(state, state.briefs, brief.runId).find(
    (version) => version.version === brief.version - 1,
  );
  const request = previous?.approvals.findLast((record) => record.decision === 'changes_requested');
  return copy(request ?? null);
}
