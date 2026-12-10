import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';

/** Supported Meta publishing platforms for the MVP. */
export const MetaPlatformSchema = z.enum(['facebook', 'instagram']);
export type MetaPlatform = z.infer<typeof MetaPlatformSchema>;

/** Lifecycle status of a simulated Meta post. */
export const PublishedPostStatusSchema = z.enum(['scheduled', 'published', 'failed']);
export type PublishedPostStatus = z.infer<typeof PublishedPostStatusSchema>;

/** A simulated Meta post (image + copy) published or scheduled for a campaign. */
export const PublishedPostSchema = z.object({
  id: EntityIdSchema,
  campaignId: EntityIdSchema,
  organisationId: EntityIdSchema,
  platform: MetaPlatformSchema,
  content: NonBlankTextSchema,
  imageUrl: NonBlankTextSchema.optional(),
  status: PublishedPostStatusSchema,
  scheduledAt: IsoDateTimeSchema.optional(),
  publishedAt: IsoDateTimeSchema.optional(),
});
export type PublishedPost = z.infer<typeof PublishedPostSchema>;
