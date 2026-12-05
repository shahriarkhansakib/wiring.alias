import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';

/**
 * The insights agent's analysis of a campaign. The client sees only `summary`; `findings` and
 * the next-run `recommendations` stay in the admin panel (D14). The data layer enforces this.
 */
export const InsightSchema = z.object({
  id: EntityIdSchema,
  campaignId: EntityIdSchema,
  summary: NonBlankTextSchema.describe('Client-visible summary, a few sentences'),
  findings: z.array(NonBlankTextSchema).describe('Staff-only analysis'),
  recommendations: z.array(NonBlankTextSchema).describe('Staff-only ideas for the next run'),
  createdAt: IsoDateTimeSchema,
});
export type Insight = z.infer<typeof InsightSchema>;

/** The part of an insight a client may see (D14). */
export const InsightSummarySchema = InsightSchema.pick({
  id: true,
  campaignId: true,
  summary: true,
  createdAt: true,
});
export type InsightSummary = z.infer<typeof InsightSummarySchema>;
