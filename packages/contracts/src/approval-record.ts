import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';

/** Which side made a decision: Alias staff (always first) or the client. */
export const ApprovalSideSchema = z
  .enum(['staff', 'client'])
  .describe('staff approve first, then the client');
export type ApprovalSide = z.infer<typeof ApprovalSideSchema>;

/** What was decided on one version. */
export const ApprovalDecisionSchema = z.enum(['approved', 'changes_requested']);
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;

/**
 * One decision on one version of an output (brief, budget plan, creative set), embedded in that
 * version's `approvals`. A change request always carries the comment that explains it.
 */
export const ApprovalRecordSchema = z
  .object({
    by: EntityIdSchema.describe('The persona who decided'),
    side: ApprovalSideSchema,
    decision: ApprovalDecisionSchema,
    comment: NonBlankTextSchema.nullable().describe(
      'Required for changes_requested; null for a plain approval',
    ),
    at: IsoDateTimeSchema,
  })
  .refine((record) => record.decision !== 'changes_requested' || record.comment !== null, {
    message: 'A change request needs a comment',
    path: ['comment'],
  })
  .refine((record) => record.decision !== 'approved' || record.comment === null, {
    message: 'A plain approval has no comment',
    path: ['comment'],
  });
export type ApprovalRecord = z.infer<typeof ApprovalRecordSchema>;
