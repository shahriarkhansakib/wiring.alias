import { z } from 'zod';
import { ApprovalStatusSchema } from './approval-status.js';
import { PlacementSchema } from './budget-plan.js';
import { IsoDateTimeSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';
import { createPaginatedResponseSchema, StaffQueueQuerySchema } from './pagination.js';
import { RunStageSchema } from './run.js';

export const PLAN_TEXT_MAX_LENGTH = 2000;
export const PLAN_COMMENT_MAX_LENGTH = 2000;
export const PLAN_MAX_AMOUNT_POISHA = 2_147_483_647;

export const PlanClientDecisionSchema = z.enum(['approved', 'changes_requested']);
export type PlanClientDecision = z.infer<typeof PlanClientDecisionSchema>;

export const PlanAmountPoishaSchema = BdtAmountSchema.max(
  PLAN_MAX_AMOUNT_POISHA,
  `Amount must not exceed ${PLAN_MAX_AMOUNT_POISHA} poisha`,
);
export type PlanAmountPoisha = z.infer<typeof PlanAmountPoishaSchema>;

export const PlanAllocationSchema = z.object({
  placement: PlacementSchema,
  amount: PlanAmountPoishaSchema,
});
export type PlanAllocation = z.infer<typeof PlanAllocationSchema>;

export const PlanExpectedMessagesSchema = z
  .object({
    low: z.int().nonnegative().max(PLAN_MAX_AMOUNT_POISHA),
    high: z.int().nonnegative().max(PLAN_MAX_AMOUNT_POISHA),
  })
  .refine((range) => range.low <= range.high, {
    message: 'low must not be greater than high',
    path: ['high'],
  });
export type PlanExpectedMessages = z.infer<typeof PlanExpectedMessagesSchema>;

const PlanLineTextSchema = z.string().trim().min(1).max(PLAN_TEXT_MAX_LENGTH);

export const PlanResearchSummarySchema = z.object({
  points: z.array(PlanLineTextSchema).min(1),
  competitorNotes: z.array(PlanLineTextSchema),
  assumptions: z.array(PlanLineTextSchema),
});
export type PlanResearchSummary = z.infer<typeof PlanResearchSummarySchema>;

export const PlanCommentSchema = z
  .string()
  .trim()
  .min(1, 'Change request comment is required')
  .max(PLAN_COMMENT_MAX_LENGTH);

export const BudgetPlanDtoSchema = z
  .object({
    id: z.uuid(),
    organisationId: z.uuid(),
    campaignId: z.uuid(),
    version: z.int().positive(),
    status: ApprovalStatusSchema,
    totalPoisha: PlanAmountPoishaSchema,
    durationDays: z.int().positive().max(PLAN_MAX_AMOUNT_POISHA),
    allocations: z.array(PlanAllocationSchema).min(1),
    expectedResults: z.object({
      messages: PlanExpectedMessagesSchema,
    }),
    researchSummary: PlanResearchSummarySchema,
    createdByUserId: z.uuid().nullable(),
    staffApprovedByUserId: z.uuid().nullable(),
    staffApprovedAt: IsoDateTimeSchema.nullable(),
    clientDecision: PlanClientDecisionSchema.nullable(),
    clientDecidedByUserId: z.uuid().nullable(),
    clientDecidedAt: IsoDateTimeSchema.nullable(),
    clientComment: PlanCommentSchema.nullable(),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
  })
  .refine(
    (plan) => plan.allocations.reduce((sum, line) => sum + line.amount, 0) === plan.totalPoisha,
    {
      message: 'The allocations must add up to totalPoisha',
      path: ['allocations'],
    },
  )
  .refine(
    (plan) =>
      new Set(plan.allocations.map((line) => line.placement)).size === plan.allocations.length,
    {
      message: 'Each placement appears once',
      path: ['allocations'],
    },
  );
export type BudgetPlanDto = z.infer<typeof BudgetPlanDtoSchema>;

export const PlanOrganisationParamsSchema = z.object({
  id: z.uuid(),
});
export type PlanOrganisationParams = z.infer<typeof PlanOrganisationParamsSchema>;

export const PlanCampaignParamsSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
});
export type PlanCampaignParams = z.infer<typeof PlanCampaignParamsSchema>;

export const PlanIdParamsSchema = z.object({
  id: z.uuid(),
  planId: z.uuid(),
});
export type PlanIdParams = z.infer<typeof PlanIdParamsSchema>;

export const ListPlansQuerySchema = z.object({
  campaignId: z.uuid(),
});
export type ListPlansQuery = z.infer<typeof ListPlansQuerySchema>;

export const GeneratePlanRequestSchema = z
  .object({
    campaignId: z.uuid(),
  })
  .strict();
export type GeneratePlanRequest = z.infer<typeof GeneratePlanRequestSchema>;

export const ApprovePlanRequestSchema = z
  .object({
    internalOnly: z.boolean().optional(),
  })
  .strict();
export type ApprovePlanRequest = z.infer<typeof ApprovePlanRequestSchema>;

export const RequestPlanChangesRequestSchema = z
  .object({
    comment: PlanCommentSchema,
  })
  .strict();
export type RequestPlanChangesRequest = z.infer<typeof RequestPlanChangesRequestSchema>;

export const PlanResponseSchema = z.object({
  plan: BudgetPlanDtoSchema,
});
export type PlanResponse = z.infer<typeof PlanResponseSchema>;

export const LatestPlanResponseSchema = z.object({
  plan: BudgetPlanDtoSchema.nullable(),
});
export type LatestPlanResponse = z.infer<typeof LatestPlanResponseSchema>;

export const ListPlansResponseSchema = z.object({
  items: z.array(BudgetPlanDtoSchema),
  total: z.int().nonnegative(),
});
export type ListPlansResponse = z.infer<typeof ListPlansResponseSchema>;

export const RequestPlanChangesResponseSchema = z.object({
  plan: BudgetPlanDtoSchema,
});
export type RequestPlanChangesResponse = z.infer<typeof RequestPlanChangesResponseSchema>;

export const PlannerQueueOrganisationSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
});
export type PlannerQueueOrganisation = z.infer<typeof PlannerQueueOrganisationSchema>;

export const PlannerQueueCampaignSchema = z.object({
  id: z.uuid(),
  number: z.int().positive(),
  name: z.string().trim().min(1),
  stage: RunStageSchema,
  startedAt: IsoDateTimeSchema,
});
export type PlannerQueueCampaign = z.infer<typeof PlannerQueueCampaignSchema>;

export const PlannerQueueBriefSummarySchema = z.object({
  id: z.uuid(),
  version: z.int().positive(),
  durationDays: z.int().positive(),
  budget: BdtAmountSchema,
});
export type PlannerQueueBriefSummary = z.infer<typeof PlannerQueueBriefSummarySchema>;

export const PlannerQueueItemSchema = z.object({
  organisation: PlannerQueueOrganisationSchema,
  campaign: PlannerQueueCampaignSchema,
  brief: PlannerQueueBriefSummarySchema,
  plan: BudgetPlanDtoSchema.nullable(),
});
export type PlannerQueueItem = z.infer<typeof PlannerQueueItemSchema>;

export const PlannerQueueQuerySchema = StaffQueueQuerySchema;
export type PlannerQueueQuery = z.infer<typeof PlannerQueueQuerySchema>;

export const PlannerQueueResponseSchema = createPaginatedResponseSchema(PlannerQueueItemSchema);
export type PlannerQueueResponse = z.infer<typeof PlannerQueueResponseSchema>;
