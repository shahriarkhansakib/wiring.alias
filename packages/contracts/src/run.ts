import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema } from './ids-and-times.js';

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

/**
 * One cycle for one client: brief → budget plan → creative set → campaign → insights (D3). The
 * organisation's current run is the one with the highest `number`. Created at the intake's email
 * step, once the organisation is known.
 */
export const RunSchema = z.object({
  id: EntityIdSchema,
  organisationId: EntityIdSchema,
  number: z.int().positive().describe('1 for the first run of an organisation, then 2, 3, …'),
  stage: RunStageSchema,
  startedAt: IsoDateTimeSchema,
});
export type Run = z.infer<typeof RunSchema>;
