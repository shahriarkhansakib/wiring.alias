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
