import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';

/** A campaign on Meta: running, paused, or finished. */
export const CampaignStatusSchema = z.enum(['live', 'paused', 'ended']);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

/** The ads Alias published on the client's own Meta ad account for one run. */
export const CampaignSchema = z.object({
  id: EntityIdSchema,
  runId: EntityIdSchema,
  organisationId: EntityIdSchema,
  name: NonBlankTextSchema,
  status: CampaignStatusSchema,
  publishedAt: IsoDateTimeSchema,
  budget: BdtAmountSchema,
  creativeSetId: EntityIdSchema.describe('The approved creative set that was published'),
});
export type Campaign = z.infer<typeof CampaignSchema>;
