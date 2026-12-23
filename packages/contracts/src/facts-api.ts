import { z } from 'zod';
import { type ClientFacts, ClientFactsSchema } from './client-facts.js';
import { IsoDateTimeSchema } from './ids-and-times.js';
import { KnowledgeFactSchema, KnowledgeSourceSchema } from './knowledge-fact.js';
import { BdtAmountSchema } from './money.js';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './pagination.js';

export const CLIENT_FACT_TEXT_MAX_LENGTH = 2000;
export const CLIENT_FACT_LIST_ITEM_MAX_LENGTH = 500;
export const CLIENT_FACT_LIST_MAX_ITEMS = 50;
export const KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH = 1000;

export function createEmptyClientFactsFields(): Omit<ClientFacts, 'organisationId'> {
  return {
    companyName: null,
    industry: null,
    website: null,
    businessDescription: null,
    businessLocation: null,
    productName: null,
    category: null,
    retailPrice: null,
    description: null,
    uniqueSellingProposition: null,
    primaryOffer: null,
    secondaryOffer: null,
    keyFeatures: [],
    mainBenefits: [],
    primaryObjective: null,
    desiredResult: null,
    secondaryObjectives: [],
    keyPerformanceIndicators: [],
    ageRange: null,
    gender: null,
    location: null,
    audienceDescription: null,
    demographics: null,
    customerPainPoints: [],
    totalBudget: null,
    currency: null,
    budgetType: null,
    flexibility: null,
    targetDuration: null,
    launchReadiness: null,
    expectedLaunchDate: null,
    importantDeadlines: [],
    brandVoice: null,
    brandPersonality: null,
    brandPositioning: null,
    brandGuidelines: null,
    brandColors: [],
    visualStyle: null,
    preferredPlatforms: [],
    competitorNames: [],
    contentTypes: [],
    previousExperience: null,
    otherClientPreferences: null,
    courierPartner: null,
    responseTime: null,
  };
}

export function buildEmptyClientFacts(organisationId: string): ClientFacts {
  return ClientFactsSchema.parse({
    organisationId,
    ...createEmptyClientFactsFields(),
  });
}

export function normalizeClientFactsData(
  organisationId: string,
  data: Record<string, unknown>,
): ClientFacts {
  return ClientFactsSchema.parse({
    ...createEmptyClientFactsFields(),
    ...data,
    organisationId,
  });
}

const NullableFactTextSchema = z.string().trim().min(1).max(CLIENT_FACT_TEXT_MAX_LENGTH).nullable();

const FactListSchema = z
  .array(z.string().trim().min(1).max(CLIENT_FACT_LIST_ITEM_MAX_LENGTH))
  .max(CLIENT_FACT_LIST_MAX_ITEMS);

export const UpdateClientFactsRequestSchema = z
  .object({
    // Business Profile (5)
    companyName: NullableFactTextSchema.optional(),
    industry: NullableFactTextSchema.optional(),
    website: NullableFactTextSchema.optional(),
    businessDescription: NullableFactTextSchema.optional(),
    businessLocation: NullableFactTextSchema.optional(),

    // Product & Offering (9)
    productName: NullableFactTextSchema.optional(),
    category: NullableFactTextSchema.optional(),
    retailPrice: NullableFactTextSchema.optional(),
    description: NullableFactTextSchema.optional(),
    uniqueSellingProposition: NullableFactTextSchema.optional(),
    primaryOffer: NullableFactTextSchema.optional(),
    secondaryOffer: NullableFactTextSchema.optional(),
    keyFeatures: FactListSchema.optional(),
    mainBenefits: FactListSchema.optional(),

    // Campaign Objectives (4)
    primaryObjective: NullableFactTextSchema.optional(),
    desiredResult: NullableFactTextSchema.optional(),
    secondaryObjectives: FactListSchema.optional(),
    keyPerformanceIndicators: FactListSchema.optional(),

    // Client-Stated Audience (6)
    ageRange: NullableFactTextSchema.optional(),
    gender: NullableFactTextSchema.optional(),
    location: NullableFactTextSchema.optional(),
    audienceDescription: NullableFactTextSchema.optional(),
    demographics: NullableFactTextSchema.optional(),
    customerPainPoints: FactListSchema.optional(),

    // Budget Allocation (4)
    totalBudget: BdtAmountSchema.nullable().optional(),
    currency: NullableFactTextSchema.optional(),
    budgetType: NullableFactTextSchema.optional(),
    flexibility: NullableFactTextSchema.optional(),

    // Execution Timeline (4)
    targetDuration: NullableFactTextSchema.optional(),
    launchReadiness: NullableFactTextSchema.optional(),
    expectedLaunchDate: IsoDateTimeSchema.nullable().optional(),
    importantDeadlines: FactListSchema.optional(),

    // Brand Identity (6)
    brandVoice: NullableFactTextSchema.optional(),
    brandPersonality: NullableFactTextSchema.optional(),
    brandPositioning: NullableFactTextSchema.optional(),
    brandGuidelines: NullableFactTextSchema.optional(),
    brandColors: FactListSchema.optional(),
    visualStyle: NullableFactTextSchema.optional(),

    // Marketing Preferences (7)
    preferredPlatforms: FactListSchema.optional(),
    competitorNames: FactListSchema.optional(),
    contentTypes: FactListSchema.optional(),
    previousExperience: NullableFactTextSchema.optional(),
    otherClientPreferences: NullableFactTextSchema.optional(),
    courierPartner: NullableFactTextSchema.optional(),
    responseTime: NullableFactTextSchema.optional(),
  })
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, {
    message: 'At least one client fact field must be provided',
  });
export type UpdateClientFactsRequest = z.infer<typeof UpdateClientFactsRequestSchema>;

export const ClientFactsResponseSchema = z.object({
  clientFacts: ClientFactsSchema,
  createdAt: IsoDateTimeSchema.nullable(),
  updatedAt: IsoDateTimeSchema.nullable(),
});
export type ClientFactsResponse = z.infer<typeof ClientFactsResponseSchema>;

export const FactsOrganisationParamsSchema = z.object({
  id: z.uuid(),
});
export type FactsOrganisationParams = z.infer<typeof FactsOrganisationParamsSchema>;

export const KnowledgeFactParamsSchema = z.object({
  id: z.uuid(),
  factId: z.uuid(),
});
export type KnowledgeFactParams = z.infer<typeof KnowledgeFactParamsSchema>;

export const KnowledgeFactDtoSchema = KnowledgeFactSchema.extend({
  campaignId: z.uuid().nullable(),
  createdByUserId: z.uuid().nullable(),
});
export type KnowledgeFactDto = z.infer<typeof KnowledgeFactDtoSchema>;

export const ListKnowledgeFactsQuerySchema = PaginationQuerySchema.extend({
  campaignId: z.uuid().optional(),
});
export type ListKnowledgeFactsQuery = z.infer<typeof ListKnowledgeFactsQuerySchema>;

export const CreateKnowledgeFactRequestSchema = z.object({
  statement: z.string().trim().min(1).max(KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH),
  campaignId: z.uuid().nullable().optional(),
  source: KnowledgeSourceSchema.optional(),
});
export type CreateKnowledgeFactRequest = z.infer<typeof CreateKnowledgeFactRequestSchema>;

export const UpdateKnowledgeFactRequestSchema = z.object({
  statement: z.string().trim().min(1).max(KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH),
});
export type UpdateKnowledgeFactRequest = z.infer<typeof UpdateKnowledgeFactRequestSchema>;

export const ListKnowledgeFactsResponseSchema =
  createPaginatedResponseSchema(KnowledgeFactDtoSchema);
export type ListKnowledgeFactsResponse = z.infer<typeof ListKnowledgeFactsResponseSchema>;

export const KnowledgeFactResponseSchema = z.object({
  fact: KnowledgeFactDtoSchema,
});
export type KnowledgeFactResponse = z.infer<typeof KnowledgeFactResponseSchema>;

export const DeleteKnowledgeFactResponseSchema = z.object({
  deleted: z.literal(true),
  id: z.uuid(),
});
export type DeleteKnowledgeFactResponse = z.infer<typeof DeleteKnowledgeFactResponseSchema>;
