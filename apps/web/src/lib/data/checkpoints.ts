import { type CheckpointId, CheckpointIdSchema, type DemoState } from '@alias/contracts';
import { createStartState } from '@/mocks/start-state';
import {
  type CheckpointMarker,
  STORY_ORGANISATION_ID,
  type StoryStep,
  storyScript,
} from '@/mocks/story-script';
import { sessionPersona } from './access';
import { applyApproveBrief, applyRequestBriefChanges } from './briefs';
import { applyPublishCampaign, applyRecordResults, campaignIdOfRun } from './campaigns';
import {
  applyAiReply,
  applyCompleteIntake,
  applySendMessage,
  applyStartIntake,
} from './conversations';
import { applyApproveCreatives, applyGenerateCreatives } from './creatives';
import { DemoError } from './errors';
import { applyConnectMeta } from './meta';
import { applyApprovePlan, applyGeneratePlan } from './plans';
import { currentRunOf } from './runs';
import { applySignIn } from './session';
import { sessionFor } from './session-rules';
import { commit } from './store';

/**
 * Demo checkpoints (docs/screen-map.md, "Demo checkpoints", Q3): named states along the story,
 * built by replaying the story script through the same pure transitions the app runs. A checkpoint
 * is `start` plus every step above its marker in `src/mocks/story-script.ts`.
 */

/** Every checkpoint id, in story order. */
export const CHECKPOINT_IDS = CheckpointIdSchema.options;

function isMarker(entry: StoryStep | CheckpointMarker): entry is CheckpointMarker {
  return 'checkpoint' in entry;
}

/** The story organisation's current run id (steps never name generated ids). */
function storyRunId(state: DemoState): string {
  const run = currentRunOf(state, STORY_ORGANISATION_ID);
  if (!run) throw new DemoError('not_found', 'The story organisation has no run yet.');
  return run.id;
}

/** The visitor's intake conversation id. */
function intakeConversationId(state: DemoState): string {
  const intake = state.conversations.find((conversation) => conversation.organisationId === null);
  if (!intake) throw new DemoError('not_found', 'There is no intake conversation.');
  return intake.id;
}

/** Applies one story step: the same transition the matching app action runs, without delays. */
export function applyStoryStep(state: DemoState, step: StoryStep): DemoState {
  switch (step.action) {
    case 'signIn':
      return applySignIn(state, { email: step.email });
    case 'startIntake':
      return applyStartIntake(state);
    case 'answerIntake': {
      const conversationId = intakeConversationId(state);
      const sent = applySendMessage(state, { conversationId, text: step.text });
      return applyAiReply(sent, { conversationId });
    }
    case 'completeIntake':
      return applyCompleteIntake(state, { email: step.email });
    case 'approveBrief':
      return applyApproveBrief(state, { runId: storyRunId(state), side: step.side });
    case 'requestBriefChanges':
      return applyRequestBriefChanges(state, { runId: storyRunId(state), comment: step.comment });
    case 'generatePlan':
      return applyGeneratePlan(state, { runId: storyRunId(state) });
    case 'approvePlan':
      return applyApprovePlan(state, { runId: storyRunId(state), side: step.side });
    case 'generateCreatives':
      return applyGenerateCreatives(state, { runId: storyRunId(state) });
    case 'approveCreatives':
      return applyApproveCreatives(state, { runId: storyRunId(state), side: step.side });
    case 'connectMeta':
      return applyConnectMeta(state, {
        organisationId: STORY_ORGANISATION_ID,
        adAccountId: step.adAccountId,
      });
    case 'publishCampaign':
      return applyPublishCampaign(state, { runId: storyRunId(state) });
    case 'recordResults':
      return applyRecordResults(state, { campaignId: campaignIdOfRun(state, storyRunId(state)) });
  }
}

/**
 * The state at a checkpoint: `start` plus the story steps before its marker. Pure and
 * deterministic: the same id always gives the same state. Throws `invalid_input` for an unknown id.
 */
export function buildCheckpoint(id: CheckpointId): DemoState {
  const parsed = CheckpointIdSchema.safeParse(id);
  if (!parsed.success)
    throw new DemoError('invalid_input', `There is no checkpoint "${String(id)}".`);
  let state = createStartState();
  for (const entry of storyScript) {
    if (isMarker(entry)) {
      if (entry.checkpoint === parsed.data) return state;
    } else {
      state = applyStoryStep(state, entry);
    }
  }
  throw new DemoError('invalid_input', `The story script has no marker for "${parsed.data}".`);
}

/** Replaces the demo with a checkpoint, including the session the replay ended with (tests). */
export async function loadCheckpoint(id: CheckpointId): Promise<void> {
  const checkpoint = buildCheckpoint(id);
  commit(() => checkpoint);
}

/**
 * Reset demo (the demo toolbar, Q3): replaces the demo with a checkpoint, `start` by default, and
 * keeps whoever is viewing the demo signed in, with their workspace if they may still see it. So a
 * reviewer viewing as Farzana stays Farzana.
 */
export async function resetDemo(id: CheckpointId = 'start'): Promise<void> {
  const checkpoint = buildCheckpoint(id);
  commit((current) => {
    const viewer = sessionPersona(current);
    const persona = viewer
      ? (checkpoint.personas.find((candidate) => candidate.id === viewer.id) ?? null)
      : null;
    return {
      ...checkpoint,
      session: sessionFor(checkpoint, persona, current.session.selectedOrganisationId),
    };
  });
}
