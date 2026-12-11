import {
  type ApprovalSide,
  type BudgetPlan,
  type CallToAction,
  type ClientOrganisation,
  CreativeSchema,
  type CreativeSet,
  type CreativeTextAlign,
  type DemoState,
  type Run,
} from '@alias/contracts';
import { creativeContents, creativeVariants } from '@/mocks/scripted-outputs';
import { canSeeOrganisation, isStaff, requireSide, requireSignedIn, requireStaff } from './access';
import { approveOnSide, clientRequestChanges, staffInternalApprove } from './approval';
import { DemoError } from './errors';
import { copy, nextId, replaceById, tick } from './records';
import { currentRunOf, requireRunAccess, withRunStage } from './runs';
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

/** Staff edit a creative's copy and style while its set is in `staff_review`. */
export type UpdateCreativeInput = {
  runId: string;
  creativeId: string;
  primaryText: string;
  headline: string;
  callToAction: CallToAction;
  textAlign?: CreativeTextAlign;
  scrim?: boolean;
};

const CreativePatchSchema = CreativeSchema.pick({
  primaryText: true,
  headline: true,
  callToAction: true,
  textAlign: true,
  scrim: true,
});

export function applyUpdateCreative(state: DemoState, input: UpdateCreativeInput): DemoState {
  const run = requireRunAccess(state, input.runId);
  requireStaff(state, run.organisationId);
  const set = latestOf(state.creativeSets, run.id);
  if (!set) throw new DemoError('not_found', `Run "${run.id}" has no creatives yet.`);
  if (set.status !== 'staff_review') {
    throw new DemoError(
      'invalid_transition',
      'Creatives can only be edited while in staff review.',
    );
  }
  const index = set.creatives.findIndex((creative) => creative.id === input.creativeId);
  if (index === -1) {
    throw new DemoError('not_found', `Creative "${input.creativeId}" was not found.`);
  }
  const parsed = CreativePatchSchema.safeParse({
    primaryText: input.primaryText.trim(),
    headline: input.headline.trim(),
    callToAction: input.callToAction,
    textAlign: input.textAlign,
    scrim: input.scrim,
  });
  if (!parsed.success) {
    throw new DemoError(
      'invalid_input',
      parsed.error.issues[0]?.message ?? 'Invalid creative copy or style.',
    );
  }
  const nextCreatives = set.creatives.map((creative, i) =>
    i === index ? { ...creative, ...parsed.data } : creative,
  );
  const nextSet: CreativeSet = { ...set, creatives: nextCreatives };
  return { ...state, creativeSets: replaceById(state.creativeSets, nextSet) };
}

/** Staff regenerate one creative while its set is in `staff_review`, cycling scripted variants. */
export function applyRegenerateCreative(
  state: DemoState,
  input: { runId: string; creativeId: string; feedback?: string },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  requireStaff(state, run.organisationId);
  const set = latestOf(state.creativeSets, run.id);
  if (!set) throw new DemoError('not_found', `Run "${run.id}" has no creatives yet.`);
  if (set.status !== 'staff_review') {
    throw new DemoError(
      'invalid_transition',
      'Creatives can only be regenerated while in staff review.',
    );
  }
  const index = set.creatives.findIndex((creative) => creative.id === input.creativeId);
  if (index === -1) {
    throw new DemoError('not_found', `Creative "${input.creativeId}" was not found.`);
  }
  const current = set.creatives[index];
  if (!current) {
    throw new DemoError('not_found', `Creative "${input.creativeId}" was not found.`);
  }
  const variants = creativeVariants[current.placement];
  const currentVariantIndex = variants.findIndex(
    (variant) =>
      variant.imageSrc === current.imageSrc &&
      variant.headline === current.headline &&
      variant.primaryText === current.primaryText &&
      variant.callToAction === current.callToAction,
  );
  const nextVariant = variants[(currentVariantIndex + 1) % variants.length];
  if (!nextVariant) {
    throw new DemoError('not_found', `No variant available for "${current.placement}".`);
  }
  const { state: ticked } = tick(state);
  const nextCreatives = set.creatives.map((creative, i) =>
    i === index ? { id: creative.id, ...structuredClone(nextVariant) } : creative,
  );
  return {
    ...ticked,
    creativeSets: replaceById(ticked.creativeSets, { ...set, creatives: nextCreatives }),
  };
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

/**
 * The client requests changes on the creative set: closes the current version as
 * `changes_requested` with the comment and creates the next version in `staff_review` (D8).
 */
export function applyRequestCreativeChanges(
  state: DemoState,
  input: { runId: string; comment: string },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, 'client', run.organisationId);
  const set = latestOf(state.creativeSets, run.id);
  if (!set) throw new DemoError('not_found', `Run "${run.id}" has no creatives yet.`);
  const { state: ticked, now } = tick(state);
  const closed = clientRequestChanges(set, persona.id, input.comment, now, 'the creative set');
  const nextSetId = nextId('creative-set', ticked.creativeSets);
  const nextVersion: CreativeSet = {
    id: nextSetId,
    runId: run.id,
    version: set.version + 1,
    status: 'staff_review',
    approvals: [],
    creatives: creativeContents.map((content, index) => ({
      id: `${nextSetId}-creative-${index + 1}`,
      ...structuredClone(content),
    })),
  };
  return {
    ...ticked,
    creativeSets: [...replaceById(ticked.creativeSets, closed), nextVersion],
  };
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

export function applyInternalApproveCreatives(
  state: DemoState,
  input: { runId: string },
): DemoState {
  const run = requireRunAccess(state, input.runId);
  const persona = requireSide(state, 'staff', run.organisationId);
  const set = latestOf(state.creativeSets, run.id);
  if (!set) throw new DemoError('not_found', `Run "${run.id}" has no creatives yet.`);
  const { state: ticked, now } = tick(state);
  const approved = staffInternalApprove(set, persona.id, now, 'the creative set');
  return { ...ticked, creativeSets: replaceById(ticked.creativeSets, approved) };
}

export async function internalApproveCreatives(input: { runId: string }): Promise<void> {
  commit((state) => applyInternalApproveCreatives(state, input));
}

export async function updateCreative(input: UpdateCreativeInput): Promise<void> {
  commit((state) => applyUpdateCreative(state, input));
}

/** "Regenerating…" with the shared delay, then swaps in the next scripted variant. */
export async function regenerateCreative(input: {
  runId: string;
  creativeId: string;
  feedback?: string;
}): Promise<void> {
  applyRegenerateCreative(readState(), input);
  await simulateWork('generate');
  commit((state) => applyRegenerateCreative(state, input));
}

export async function requestCreativeChanges(input: {
  runId: string;
  comment: string;
}): Promise<void> {
  commit((state) => applyRequestCreativeChanges(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

/** The run's current creative set as the signed-in persona may see it (Q1), or `null`. */
export async function getCreativeSet(runId: string): Promise<CreativeSet | null> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.creativeSets, runId).at(-1) ?? null);
}

/** Every version of the run's creative set the signed-in persona may see, oldest first. */
export async function getCreativeSetVersions(runId: string): Promise<CreativeSet[]> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(visibleVersions(state, state.creativeSets, runId));
}

/** One run in the creative studio's queue: its client, its approved plan and its set, if any. */
export type StudioItem = {
  run: Run;
  organisation: ClientOrganisation;
  plan: BudgetPlan;
  creativeSet: CreativeSet | null;
};

/**
 * The creative studio's queue (`/admin/studio`): every current run at the creatives stage of a
 * client the staff member may see, oldest run first. A run joins when the client approves its
 * plan and leaves when the client approves its creatives (the run moves on to publishing). Staff
 * only.
 */
export async function listStudioQueue(): Promise<StudioItem[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  if (!isStaff(persona)) throw new DemoError('forbidden', 'Only Alias staff use the studio.');
  const items: StudioItem[] = [];
  for (const organisation of state.organisations) {
    if (!canSeeOrganisation(state, persona, organisation.id)) continue;
    const run = currentRunOf(state, organisation.id);
    if (run?.stage !== 'creatives') continue;
    const plan = latestOf(state.budgetPlans, run.id);
    if (!plan) continue;
    items.push({ run, organisation, plan, creativeSet: latestOf(state.creativeSets, run.id) });
  }
  items.sort((a, b) => Date.parse(a.run.startedAt) - Date.parse(b.run.startedAt));
  return copy(items);
}
