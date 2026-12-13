import { z } from 'zod';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';
import { MetaPlatformSchema } from './published-post.js';

const NonNegativeIntSchema = z.number().int().min(0);
const EngagementRateSchema = z.number().min(0);

/** A single daily data point in a post's performance timeline. */
export const TimelinePointSchema = z.object({
  date: NonBlankTextSchema,
  impressions: NonNegativeIntSchema,
  reach: NonNegativeIntSchema,
  likes: NonNegativeIntSchema,
  comments: NonNegativeIntSchema,
  shares: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  engagementRate: EngagementRateSchema,
});
export type TimelinePoint = z.infer<typeof TimelinePointSchema>;

/** Normalized analytics metrics and timeline for a single Meta post. */
export const PostAnalyticsSchema = z.object({
  postId: EntityIdSchema,
  organisationId: EntityIdSchema,
  platform: MetaPlatformSchema,
  impressions: NonNegativeIntSchema,
  reach: NonNegativeIntSchema,
  likes: NonNegativeIntSchema,
  comments: NonNegativeIntSchema,
  shares: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  engagementRate: EngagementRateSchema,
  timeline: z.array(TimelinePointSchema),
});
export type PostAnalytics = z.infer<typeof PostAnalyticsSchema>;

/** Aggregated analytics overview across Meta posts. */
export const AnalyticsOverviewSchema = z.object({
  totalPosts: NonNegativeIntSchema,
  impressions: NonNegativeIntSchema,
  reach: NonNegativeIntSchema,
  likes: NonNegativeIntSchema,
  comments: NonNegativeIntSchema,
  shares: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  engagementRate: EngagementRateSchema,
});
export type AnalyticsOverview = z.infer<typeof AnalyticsOverviewSchema>;
