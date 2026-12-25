import { z } from 'zod';
import { ApprovalStatusSchema } from './approval-status.js';
import { AudienceSchema } from './brief.js';
import { IsoDateTimeSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './pagination.js';
import { RunStageSchema } from './run.js';

export const BRIEF_TEXT_MAX_LENGTH = 2000;
export const BRIEF_COMMENT_MAX_LENGTH = 2000;

export const BriefClientDecisionSchema = z.enum(['approved', 'changes_requested']);
export type BriefClientDecision = z.infer<typeof BriefClientDecisionSchema>;

export const BriefDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  campaignId: z.uuid(),
  version: z.int().positive(),
  status: ApprovalStatusSchema,
  businessName: z.string().trim().min(1).max(BRIEF_TEXT_MAX_LENGTH),
  offer: z.string().trim().min(1).max(BRIEF_TEXT_MAX_LENGTH),
  goal: z.string().trim().min(1).max(BRIEF_TEXT_MAX_LENGTH),
  audience: AudienceSchema,
  budget: BdtAmountSchema,
  durationDays: z.int().positive(),
  keyMessage: z.string().trim().min(1).max(BRIEF_TEXT_MAX_LENGTH),
  tone: z.string().trim().min(1).max(BRIEF_TEXT_MAX_LENGTH),
  createdByUserId: z.uuid().nullable(),
  staffApprovedByUserId: z.uuid().nullable(),
  staffApprovedAt: IsoDateTimeSchema.nullable(),
  clientDecision: BriefClientDecisionSchema.nullable(),
  clientDecidedByUserId: z.uuid().nullable(),
  clientDecidedAt: IsoDateTimeSchema.nullable(),
  clientComment: z.string().trim().min(1).max(BRIEF_COMMENT_MAX_LENGTH).nullable(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type BriefDto = z.infer<typeof BriefDtoSchema>;

export const BriefOrganisationParamsSchema = z.object({
  id: z.uuid(),
});
export type BriefOrganisationParams = z.infer<typeof BriefOrganisationParamsSchema>;

export const BriefCampaignParamsSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
});
export type BriefCampaignParams = z.infer<typeof BriefCampaignParamsSchema>;

export const BriefIdParamsSchema = z.object({
  id: z.uuid(),
  briefId: z.uuid(),
});
export type BriefIdParams = z.infer<typeof BriefIdParamsSchema>;

export const ListBriefsQuerySchema = z.object({
  campaignId: z.uuid(),
});
export type ListBriefsQuery = z.infer<typeof ListBriefsQuerySchema>;

export const GenerateBriefRequestSchema = z.object({
  campaignId: z.uuid(),
});
export type GenerateBriefRequest = z.infer<typeof GenerateBriefRequestSchema>;

export const ApproveBriefRequestSchema = z
  .object({
    internalOnly: z.boolean().optional(),
  })
  .strict();
export type ApproveBriefRequest = z.infer<typeof ApproveBriefRequestSchema>;

export const RequestBriefChangesRequestSchema = z
  .object({
    comment: z
      .string()
      .trim()
      .min(1, 'Change request comment is required')
      .max(BRIEF_COMMENT_MAX_LENGTH),
  })
  .strict();
export type RequestBriefChangesRequest = z.infer<typeof RequestBriefChangesRequestSchema>;

export const BriefResponseSchema = z.object({
  brief: BriefDtoSchema,
});
export type BriefResponse = z.infer<typeof BriefResponseSchema>;

export const LatestBriefResponseSchema = z.object({
  brief: BriefDtoSchema.nullable(),
});
export type LatestBriefResponse = z.infer<typeof LatestBriefResponseSchema>;

export const ListBriefsResponseSchema = z.object({
  items: z.array(BriefDtoSchema),
  total: z.int().nonnegative(),
});
export type ListBriefsResponse = z.infer<typeof ListBriefsResponseSchema>;

export const RequestBriefChangesResponseSchema = z.object({
  brief: BriefDtoSchema,
  nextVersion: BriefDtoSchema,
});
export type RequestBriefChangesResponse = z.infer<typeof RequestBriefChangesResponseSchema>;

export const BriefQueueOrganisationSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
});
export type BriefQueueOrganisation = z.infer<typeof BriefQueueOrganisationSchema>;

export const BriefQueueCampaignSchema = z.object({
  id: z.uuid(),
  number: z.int().positive(),
  name: z.string().trim().min(1),
  stage: RunStageSchema,
  startedAt: IsoDateTimeSchema,
});
export type BriefQueueCampaign = z.infer<typeof BriefQueueCampaignSchema>;

export const BriefQueueBriefSummarySchema = z.object({
  id: z.uuid(),
  version: z.int().positive(),
  status: ApprovalStatusSchema,
  budget: BdtAmountSchema,
  durationDays: z.int().positive(),
  updatedAt: IsoDateTimeSchema,
});
export type BriefQueueBriefSummary = z.infer<typeof BriefQueueBriefSummarySchema>;

export const BriefQueueItemSchema = z.object({
  organisation: BriefQueueOrganisationSchema,
  campaign: BriefQueueCampaignSchema,
  /** `null` when staff still have to generate the campaign's first brief. */
  brief: BriefQueueBriefSummarySchema.nullable(),
});
export type BriefQueueItem = z.infer<typeof BriefQueueItemSchema>;

export const BriefQueueQuerySchema = PaginationQuerySchema;
export type BriefQueueQuery = z.infer<typeof BriefQueueQuerySchema>;

export const BriefQueueResponseSchema = createPaginatedResponseSchema(BriefQueueItemSchema);
export type BriefQueueResponse = z.infer<typeof BriefQueueResponseSchema>;
