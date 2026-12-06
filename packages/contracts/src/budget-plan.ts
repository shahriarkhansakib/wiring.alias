import { z } from 'zod';
import { ApprovalRecordSchema } from './approval-record.js';
import { ApprovalStatusSchema } from './approval-status.js';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';

/**
 * Where on Meta the money goes. `stories` covers Facebook and Instagram Stories together. The
 * screens translate the label from `messages/en.json`.
 */
export const PlacementSchema = z
  .enum(['facebook_feed', 'instagram_feed', 'stories'])
  .describe('Meta placement');
export type Placement = z.infer<typeof PlacementSchema>;

/** One line of the budget split. */
export const AllocationSchema = z.object({
  placement: PlacementSchema,
  amount: BdtAmountSchema,
});
export type Allocation = z.infer<typeof AllocationSchema>;

/** A range of whole numbers, both ends included. */
export const CountRangeSchema = z
  .object({ low: z.int().nonnegative(), high: z.int().nonnegative() })
  .refine((range) => range.low <= range.high, {
    message: 'low must not be greater than high',
    path: ['high'],
  });
export type CountRange = z.infer<typeof CountRangeSchema>;

/** What the AG-4 planner found while researching: short findings, competitors, assumptions. */
export const ResearchSummarySchema = z.object({
  points: z.array(NonBlankTextSchema).min(1).describe('Short findings, one sentence each'),
  competitorNotes: z.array(NonBlankTextSchema),
  assumptions: z.array(NonBlankTextSchema),
});
export type ResearchSummary = z.infer<typeof ResearchSummarySchema>;

/**
 * The budget plan for a run: the total, the split by placement and the expected results. One
 * record per version, like the brief. The allocations always add up to the total.
 */
export const BudgetPlanSchema = z
  .object({
    id: EntityIdSchema,
    runId: EntityIdSchema,
    version: z.int().positive(),
    status: ApprovalStatusSchema,
    approvals: z.array(ApprovalRecordSchema),
    total: BdtAmountSchema,
    durationDays: z.int().positive(),
    allocations: z.array(AllocationSchema).min(1),
    expectedResults: z.object({
      messages: CountRangeSchema.describe('Expected message conversations, low to high'),
    }),
    researchSummary: ResearchSummarySchema,
  })
  .refine((plan) => plan.allocations.reduce((sum, line) => sum + line.amount, 0) === plan.total, {
    message: 'The allocations must add up to the total',
    path: ['allocations'],
  })
  .refine(
    (plan) =>
      new Set(plan.allocations.map((line) => line.placement)).size === plan.allocations.length,
    { message: 'Each placement appears once', path: ['allocations'] },
  );
export type BudgetPlan = z.infer<typeof BudgetPlanSchema>;
