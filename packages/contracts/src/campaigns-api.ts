import { z } from 'zod';
import { IsoDateTimeSchema } from './ids-and-times.js';
import { createPaginatedResponseSchema } from './pagination.js';
import { CampaignStepSchema, RunStageSchema } from './run.js';

export const CAMPAIGN_NAME_MAX_LENGTH = 200;

export const CampaignNameSchema = z.string().trim().min(1).max(CAMPAIGN_NAME_MAX_LENGTH);

export const CampaignDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  number: z.int().positive(),
  name: CampaignNameSchema,
  stage: RunStageSchema,
  step: CampaignStepSchema,
  startedAt: IsoDateTimeSchema,
  createdByUserId: z.uuid(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CampaignDto = z.infer<typeof CampaignDtoSchema>;

export const CampaignOrganisationParamsSchema = z.object({
  id: z.uuid(),
});
export type CampaignOrganisationParams = z.infer<typeof CampaignOrganisationParamsSchema>;

export const CampaignParamsSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
});
export type CampaignParams = z.infer<typeof CampaignParamsSchema>;

export const CreateCampaignRequestSchema = z.object({
  name: CampaignNameSchema,
});
export type CreateCampaignRequest = z.infer<typeof CreateCampaignRequestSchema>;

export const RenameCampaignRequestSchema = z.object({
  name: CampaignNameSchema,
});
export type RenameCampaignRequest = z.infer<typeof RenameCampaignRequestSchema>;

export const CampaignResponseSchema = z.object({
  campaign: CampaignDtoSchema,
});
export type CampaignResponse = z.infer<typeof CampaignResponseSchema>;

export const ListCampaignsResponseSchema = createPaginatedResponseSchema(CampaignDtoSchema);
export type ListCampaignsResponse = z.infer<typeof ListCampaignsResponseSchema>;
