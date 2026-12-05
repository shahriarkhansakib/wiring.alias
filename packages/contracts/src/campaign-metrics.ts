import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';

/**
 * What Meta reported for a campaign over a period. CTR (clicks ÷ impressions) and CPC (spend ÷
 * clicks) are worked out for display and never stored, so they can't disagree with the counts.
 */
export const CampaignMetricsSchema = z
  .object({
    campaignId: EntityIdSchema,
    from: IsoDateTimeSchema,
    to: IsoDateTimeSchema,
    spend: BdtAmountSchema,
    impressions: z.int().nonnegative(),
    clicks: z.int().nonnegative(),
    messages: z.int().nonnegative().describe('Message conversations started from the ads'),
  })
  .refine((metrics) => metrics.clicks <= metrics.impressions, {
    message: 'There cannot be more clicks than impressions',
    path: ['clicks'],
  })
  .refine((metrics) => Date.parse(metrics.from) <= Date.parse(metrics.to), {
    message: 'from must not be after to',
    path: ['to'],
  });
export type CampaignMetrics = z.infer<typeof CampaignMetricsSchema>;
