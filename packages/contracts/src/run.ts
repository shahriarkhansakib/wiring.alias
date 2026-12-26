import { z } from 'zod';

/**
 * Where a run is in the journey: chat, brief, budget plan, creatives, publishing (waiting for
 * Meta and staff), live campaign, results in.
 */
export const RunStageSchema = z
  .enum(['intake', 'brief', 'plan', 'creatives', 'publishing', 'live', 'results'])
  .describe('Stage of a run, in journey order');
export type RunStage = z.infer<typeof RunStageSchema>;

/**
 * The four UI steps shown in both client and staff campaign views (D18: Brief, Budget, Creatives,
 * Live). Mapped from `RunStage` via `RUN_STAGE_TO_STEP` / `mapRunStageToStep`.
 */
export const CAMPAIGN_STEPS = ['brief', 'budget', 'creatives', 'live'] as const;
export const CampaignStepSchema = z.enum(CAMPAIGN_STEPS);
export type CampaignStep = z.infer<typeof CampaignStepSchema>;

/**
 * Shared mapping from the seven internal `RunStage` values to the four display steps (`brief`,
 * `budget`, `creatives`, `live`).
 */
export const RUN_STAGE_TO_STEP: Readonly<Record<RunStage, CampaignStep>> = {
  intake: 'brief',
  brief: 'brief',
  plan: 'budget',
  creatives: 'creatives',
  publishing: 'live',
  live: 'live',
  results: 'live',
};

/** Maps a `RunStage` to its corresponding four-step campaign UI stage. */
export function mapRunStageToStep(stage: RunStage): CampaignStep {
  return RUN_STAGE_TO_STEP[stage];
}
