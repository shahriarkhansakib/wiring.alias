import { z } from 'zod';
import {
  BooleanQueryParamSchema,
  createPaginatedResponseSchema,
  PaginationQuerySchema,
} from './pagination.js';
import { RunStageSchema } from './run.js';

const UuidSchema = z.string().uuid();
const IsoDateTimeSchema = z.string().datetime();
const NonNegativeIntSchema = z.number().int().min(0);

export const PublishingMetaPlatformSchema = z.enum(['facebook', 'instagram']);
export type PublishingMetaPlatform = z.infer<typeof PublishingMetaPlatformSchema>;

export const PublishingImageUrlSchema = z
  .string()
  .min(1)
  .max(2048)
  .refine((value) => value.startsWith('/demo/') || value.startsWith('https://'), {
    message: 'imageUrl must start with /demo/ or https://',
  });

export const PublishingOrgParamsSchema = z.object({
  id: UuidSchema,
});

export const PublishingCampaignParamsSchema = z.object({
  id: UuidSchema,
  campaignId: UuidSchema,
});

export const PublishingPostParamsSchema = z.object({
  id: UuidSchema,
  postId: UuidSchema,
});

export const PublishingResultParamsSchema = z.object({
  id: UuidSchema,
  campaignId: UuidSchema,
  resultId: UuidSchema,
});

export const PublishingInsightParamsSchema = z.object({
  id: UuidSchema,
  campaignId: UuidSchema,
  insightId: UuidSchema,
});

export const AnalyticsPlatformQuerySchema = z.object({
  platform: z.enum(['all', 'facebook', 'instagram']).optional(),
});

export const ApiMetaConnectionResponseSchema = z.object({
  organisationId: UuidSchema,
  status: z.enum(['not_connected', 'connected']),
  adAccountName: z.string().nullable(),
  adAccountId: z.string().nullable(),
  pageName: z.string().nullable(),
  connectedByUserId: UuidSchema.nullable(),
  connectedAt: IsoDateTimeSchema.nullable(),
  canManage: z.boolean().optional(),
});
export type ApiMetaConnectionResponse = z.infer<typeof ApiMetaConnectionResponseSchema>;

export const ConnectMetaRequestSchema = z.object({
  adAccountName: z.string().trim().min(1).max(160),
  adAccountId: z.string().trim().min(1).max(80),
  pageName: z.string().trim().min(1).max(160),
});
export type ConnectMetaRequest = z.infer<typeof ConnectMetaRequestSchema>;

export const PublishCampaignRequestSchema = z.object({
  creativeSetId: UuidSchema,
  name: z.string().trim().min(1).max(160),
});
export type PublishCampaignRequest = z.infer<typeof PublishCampaignRequestSchema>;

export const ApiPublishedCampaignResponseSchema = z.object({
  id: UuidSchema,
  organisationId: UuidSchema,
  campaignId: UuidSchema,
  creativeSetId: UuidSchema,
  name: z.string(),
  status: z.enum(['live', 'paused', 'ended']),
  budgetPoisha: NonNegativeIntSchema,
  publishedByUserId: UuidSchema,
  publishedAt: IsoDateTimeSchema,
});
export type ApiPublishedCampaignResponse = z.infer<typeof ApiPublishedCampaignResponseSchema>;

export const PublishingQueueStatusSchema = z.enum([
  'waiting_for_meta',
  'ready_to_publish',
  'live',
  'paused',
  'ended',
  'blocked',
]);
export type PublishingQueueStatus = z.infer<typeof PublishingQueueStatusSchema>;

export const PublishingQueueMissingReasonSchema = z.enum([
  'meta_not_connected',
  'creative_set_not_approved',
  'budget_plan_not_approved',
]);
export type PublishingQueueMissingReason = z.infer<typeof PublishingQueueMissingReasonSchema>;

export const PublishingQueueQuerySchema = PaginationQuerySchema.extend({
  /** Only campaigns that staff can publish now (`queueStatus: 'ready_to_publish'`). */
  readyToPublish: BooleanQueryParamSchema.optional(),
});
export type PublishingQueueQuery = z.infer<typeof PublishingQueueQuerySchema>;

export const PublishingQueueItemSchema = z.object({
  organisation: z.object({
    id: UuidSchema,
    name: z.string(),
  }),
  campaign: z.object({
    id: UuidSchema,
    number: z.int().positive(),
    name: z.string(),
    stage: RunStageSchema,
    startedAt: IsoDateTimeSchema,
  }),
  meta: z.object({
    status: z.enum(['not_connected', 'connected']),
    adAccountName: z.string().nullable(),
    adAccountId: z.string().nullable(),
    pageName: z.string().nullable(),
  }),
  creativeSet: z
    .object({
      id: UuidSchema,
      version: z.int().positive(),
      status: z.enum(['staff_review', 'client_review', 'changes_requested', 'approved']),
    })
    .nullable(),
  approvedPlan: z
    .object({
      id: UuidSchema,
      version: z.int().positive(),
      totalPoisha: NonNegativeIntSchema,
    })
    .nullable(),
  publishedCampaign: ApiPublishedCampaignResponseSchema.nullable(),
  queueStatus: PublishingQueueStatusSchema,
  missing: z.array(PublishingQueueMissingReasonSchema),
});
export type PublishingQueueItem = z.infer<typeof PublishingQueueItemSchema>;

export const PublishingQueueResponseSchema =
  createPaginatedResponseSchema(PublishingQueueItemSchema);
export type PublishingQueueResponse = z.infer<typeof PublishingQueueResponseSchema>;

export const CreatePublishedPostRequestSchema = z.object({
  platform: PublishingMetaPlatformSchema,
  content: z.string().trim().min(1).max(2200),
  imageUrl: PublishingImageUrlSchema.optional(),
  scheduledAt: IsoDateTimeSchema.optional(),
});
export type CreatePublishedPostRequest = z.infer<typeof CreatePublishedPostRequestSchema>;

export const ApiPublishedPostResponseSchema = z.object({
  id: UuidSchema,
  organisationId: UuidSchema,
  campaignId: UuidSchema,
  platform: PublishingMetaPlatformSchema,
  content: z.string(),
  imageUrl: z.string().nullable(),
  status: z.enum(['scheduled', 'published', 'failed']),
  scheduledAt: IsoDateTimeSchema.nullable(),
  publishedAt: IsoDateTimeSchema.nullable(),
  createdByUserId: UuidSchema,
  createdAt: IsoDateTimeSchema,
});
export type ApiPublishedPostResponse = z.infer<typeof ApiPublishedPostResponseSchema>;

export const ListPublishedPostsResponseSchema = z.object({
  items: z.array(ApiPublishedPostResponseSchema),
});

/** The largest number the results columns can hold (PostgreSQL `integer`). */
export const CAMPAIGN_RESULT_NUMBER_MAX = 2_147_483_647;
const ResultNumberSchema = NonNegativeIntSchema.max(CAMPAIGN_RESULT_NUMBER_MAX);

const campaignResultsFields = {
  /** First and last day of the period. Both days are included. */
  periodFrom: IsoDateTimeSchema,
  periodTo: IsoDateTimeSchema,
  spendPoisha: ResultNumberSchema,
  impressions: ResultNumberSchema,
  clicks: ResultNumberSchema,
  messages: ResultNumberSchema,
};

type CampaignResultsRules = {
  clicks: number;
  impressions: number;
  periodFrom: string;
  periodTo: string;
};
const clicksWithinImpressions = (v: CampaignResultsRules) => v.clicks <= v.impressions;
const clicksWithinImpressionsError = {
  message: 'clicks cannot exceed impressions',
  path: ['clicks'],
};
const periodInOrder = (v: CampaignResultsRules) =>
  Date.parse(v.periodFrom) <= Date.parse(v.periodTo);
const periodInOrderError = {
  message: 'periodFrom must not be after periodTo',
  path: ['periodTo'],
};

export const RecordCampaignResultsRequestSchema = z
  .object(campaignResultsFields)
  .refine(clicksWithinImpressions, clicksWithinImpressionsError)
  .refine(periodInOrder, periodInOrderError);
export type RecordCampaignResultsRequest = z.infer<typeof RecordCampaignResultsRequestSchema>;

export const UpdateCampaignResultsRequestSchema = z
  .object({
    ...campaignResultsFields,
    /** `updatedAt` of the result the editor started from, so nobody overwrites a newer change. */
    expectedUpdatedAt: IsoDateTimeSchema,
  })
  .refine(clicksWithinImpressions, clicksWithinImpressionsError)
  .refine(periodInOrder, periodInOrderError);
export type UpdateCampaignResultsRequest = z.infer<typeof UpdateCampaignResultsRequestSchema>;

/** Error detail codes of a 409 answer to recording or changing results. */
export const RESULTS_PERIOD_OVERLAPS = 'RESULTS_PERIOD_OVERLAPS';
export const RESULTS_CHANGED_BY_OTHERS = 'RESULTS_CHANGED_BY_OTHERS';

export const DeleteCampaignResultsResponseSchema = z.object({ deleted: z.literal(true) });
export type DeleteCampaignResultsResponse = z.infer<typeof DeleteCampaignResultsResponseSchema>;

export const ApiCampaignMetricsResponseSchema = z.object({
  id: UuidSchema,
  organisationId: UuidSchema,
  campaignId: UuidSchema,
  periodFrom: IsoDateTimeSchema,
  periodTo: IsoDateTimeSchema,
  spendPoisha: NonNegativeIntSchema,
  impressions: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  messages: NonNegativeIntSchema,
  ctr: z.number().min(0),
  cpcPoisha: z.number().min(0),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ApiCampaignMetricsResponse = z.infer<typeof ApiCampaignMetricsResponseSchema>;

export const ListCampaignMetricsResponseSchema = z.object({
  items: z.array(ApiCampaignMetricsResponseSchema),
});

export const ApiTimelinePointSchema = z.object({
  date: z.string(),
  impressions: NonNegativeIntSchema,
  reach: NonNegativeIntSchema,
  likes: NonNegativeIntSchema,
  comments: NonNegativeIntSchema,
  shares: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  engagementRate: z.number().min(0),
});

export const ApiPostAnalyticsResponseSchema = z.object({
  postId: UuidSchema,
  organisationId: UuidSchema,
  platform: PublishingMetaPlatformSchema,
  impressions: NonNegativeIntSchema,
  reach: NonNegativeIntSchema,
  likes: NonNegativeIntSchema,
  comments: NonNegativeIntSchema,
  shares: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  engagementRate: z.number().min(0),
  timeline: z.array(ApiTimelinePointSchema),
});
export type ApiPostAnalyticsResponse = z.infer<typeof ApiPostAnalyticsResponseSchema>;

export const ListPostAnalyticsResponseSchema = z.object({
  items: z.array(ApiPostAnalyticsResponseSchema),
});

export const ApiAnalyticsOverviewResponseSchema = z.object({
  totalPosts: NonNegativeIntSchema,
  impressions: NonNegativeIntSchema,
  reach: NonNegativeIntSchema,
  likes: NonNegativeIntSchema,
  comments: NonNegativeIntSchema,
  shares: NonNegativeIntSchema,
  clicks: NonNegativeIntSchema,
  engagementRate: z.number().min(0),
});
export type ApiAnalyticsOverviewResponse = z.infer<typeof ApiAnalyticsOverviewResponseSchema>;

export const ApiCampaignInsightClientSchema = z.object({
  id: UuidSchema,
  organisationId: UuidSchema,
  campaignId: UuidSchema,
  summary: z.string(),
  createdAt: IsoDateTimeSchema,
});

export const ApiCampaignInsightStaffSchema = ApiCampaignInsightClientSchema.extend({
  findings: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export const ApiCampaignInsightResponseSchema = z.union([
  ApiCampaignInsightStaffSchema,
  ApiCampaignInsightClientSchema,
]);
export type ApiCampaignInsightResponse = z.infer<typeof ApiCampaignInsightResponseSchema>;

export const ListCampaignInsightsResponseSchema = z.object({
  items: z.array(ApiCampaignInsightResponseSchema),
});
