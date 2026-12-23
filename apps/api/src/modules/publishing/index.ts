export {
  createPublishingUseCases,
  type PublishingUseCases,
  type PublishingUseCasesDeps,
} from './application/use-cases.js';
export type {
  CreateCampaignInsightInput,
  CreateMetricsSnapshotInput,
  CreatePublishedCampaignInput,
  CreatePublishedPostInput,
  PublishingRepositoryPort,
  UpsertMetaConnectionInput,
  UpsertPostAnalyticsInput,
} from './domain/ports.js';
export {
  type CampaignInsightRecord,
  type CampaignInsightSummary,
  type CampaignMetricsSnapshotRecord,
  calculateEngagementRate,
  isAllowedPostImageUrl,
  type MetaConnectionRecord,
  type MetaConnectionStatus,
  type MetaPlatform,
  type PostAnalyticsRecord,
  PUBLISHED_POST_CONTENT_MAX_LENGTH,
  type PublishedCampaignRecord,
  type PublishedCampaignStatus,
  type PublishedPostRecord,
  type PublishedPostStatus,
  type PublishingQueueItemRecord,
  type PublishingQueueMissingReason,
  type PublishingQueueStatus,
  type TimelinePoint,
} from './domain/types.js';
export { createPublishingRouter } from './http/routes.js';
export { createDrizzlePublishingRepository } from './infrastructure/publishing-repository.js';
export {
  campaignInsights,
  campaignMetricsSnapshots,
  metaConnections,
  postAnalytics,
  publishedCampaigns,
  publishedPosts,
  publishingSchema,
} from './infrastructure/schema.js';
