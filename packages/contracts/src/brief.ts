import { z } from 'zod';
import { ApprovalRecordSchema } from './approval-record.js';
import { ApprovalStatusSchema } from './approval-status.js';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';

/** An age range in whole years, both ends included. Meta's ads accept 13 to 65. */
export const AgeRangeSchema = z
  .object({
    min: z.int().min(13).max(65),
    max: z.int().min(13).max(65),
  })
  .refine((range) => range.min <= range.max, {
    message: 'min must not be greater than max',
    path: ['max'],
  });
export type AgeRange = z.infer<typeof AgeRangeSchema>;

/** Who the ads are for. */
export const AudienceSchema = z.object({
  areas: z.array(NonBlankTextSchema).min(1).describe('Where the ads are shown (delivery areas)'),
  ageRange: AgeRangeSchema,
  interests: z.array(NonBlankTextSchema).describe('Interests to target; may be empty'),
});
export type Audience = z.infer<typeof AudienceSchema>;

/**
 * The campaign brief Alias writes from the intake chat. One record per version: the same
 * `runId`, `version` 1, 2, …; the highest is the current one, older ones are read-only.
 */
export const BriefSchema = z.object({
  id: EntityIdSchema,
  runId: EntityIdSchema,
  version: z.int().positive(),
  status: ApprovalStatusSchema,
  approvals: z.array(ApprovalRecordSchema).describe('Every decision on this version, oldest first'),
  businessName: NonBlankTextSchema,
  offer: NonBlankTextSchema.describe('What is being advertised'),
  goal: NonBlankTextSchema.describe('What the client wants from the ads'),
  audience: AudienceSchema,
  budget: BdtAmountSchema.describe('Total ad budget for the run, in poisha'),
  durationDays: z.int().positive(),
  keyMessage: NonBlankTextSchema,
  tone: NonBlankTextSchema,
});
export type Brief = z.infer<typeof BriefSchema>;
