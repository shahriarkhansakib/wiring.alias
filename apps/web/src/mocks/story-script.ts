import type { ApprovalSide, CheckpointId } from '@alias/contracts';
import { ORG_KANCHAN_BAKE_HOUSE } from './organisations';
import { FARZANA_EMAIL, TANVIR_EMAIL } from './personas';

/**
 * The story of run 1 at Kanchan Bake House as an ordered list of data-layer actions
 * (docs/screen-map.md, "The story of run 1" and "Demo checkpoints"). Each checkpoint is `start`
 * plus every step before its marker, so the checkpoints can never drift from the real actions.
 *
 * Steps are plain data. `src/lib/data/checkpoints.ts` replays them through the same pure
 * transitions the app runs. Steps never name generated ids: the replay finds the intake
 * conversation and the story organisation's current run itself.
 */
export type StoryStep =
  | { action: 'signIn'; email: string }
  | { action: 'startIntake' }
  | { action: 'answerIntake'; text: string }
  | { action: 'completeIntake'; email: string }
  | { action: 'approveBrief'; side: ApprovalSide }
  | { action: 'requestBriefChanges'; comment: string }
  | { action: 'generatePlan' }
  | { action: 'approvePlan'; side: ApprovalSide }
  | { action: 'generateCreatives' }
  | { action: 'approveCreatives'; side: ApprovalSide }
  | { action: 'connectMeta'; adAccountId: string }
  | { action: 'publishCampaign' }
  | { action: 'recordResults' };

/** A checkpoint marker: the state after every step above it. */
export type CheckpointMarker = { checkpoint: CheckpointId };

/** The organisation the story is about. */
export const STORY_ORGANISATION_ID = ORG_KANCHAN_BAKE_HOUSE;

const asFarzana: StoryStep = { action: 'signIn', email: FARZANA_EMAIL };
const asTanvir: StoryStep = { action: 'signIn', email: TANVIR_EMAIL };

export const storyScript: (StoryStep | CheckpointMarker)[] = [
  { checkpoint: 'start' },

  // 1. Farzana starts a free chat and answers with quick replies.
  { action: 'startIntake' },
  { action: 'answerIntake', text: 'Custom cakes' },
  { action: 'answerIntake', text: 'More orders through Facebook and Instagram messages' },
  { checkpoint: 'intake_in_progress' },
  { action: 'answerIntake', text: 'Dhanmondi, Mohammadpur and Lalmatia' },
  { action: 'answerIntake', text: '৳30,000 for 14 days' },

  // 2. She gives her email; brief v1 goes to staff_review (D8).
  { action: 'completeIntake', email: FARZANA_EMAIL },
  { checkpoint: 'brief_in_staff_review' },

  // 3. Tanvir approves; Farzana requests changes; v2 goes back through Tanvir; she approves.
  asTanvir,
  { action: 'approveBrief', side: 'staff' },
  { checkpoint: 'brief_in_client_review' },
  asFarzana,
  { action: 'requestBriefChanges', comment: 'Add cookie boxes for Eid gifts' },
  asTanvir,
  { action: 'approveBrief', side: 'staff' },
  asFarzana,
  { action: 'approveBrief', side: 'client' },
  { checkpoint: 'brief_approved' },

  // 4. Tanvir generates the plan and approves it; Farzana approves.
  asTanvir,
  { action: 'generatePlan' },
  { action: 'approvePlan', side: 'staff' },
  { checkpoint: 'plan_in_client_review' },
  asFarzana,
  { action: 'approvePlan', side: 'client' },
  { checkpoint: 'plan_approved' },

  // 5. Tanvir generates four creatives and approves them; Farzana approves all.
  asTanvir,
  { action: 'generateCreatives' },
  { action: 'approveCreatives', side: 'staff' },
  { checkpoint: 'creatives_in_client_review' },
  asFarzana,
  { action: 'approveCreatives', side: 'client' },
  { checkpoint: 'creatives_approved' },

  // 6. Home asks Farzana to connect Meta (D9).
  { action: 'connectMeta', adAccountId: 'act_1000000001' },
  { checkpoint: 'meta_connected' },

  // 7–8. Tanvir publishes; the results and the insights come in 14 days later (recordResults
  // moves the demo clock to the end of the campaign).
  asTanvir,
  { action: 'publishCampaign' },
  { action: 'recordResults' },
  { checkpoint: 'results_in' },
];
