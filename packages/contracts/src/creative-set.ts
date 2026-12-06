import { z } from 'zod';
import { ApprovalRecordSchema } from './approval-record.js';
import { ApprovalStatusSchema } from './approval-status.js';
import { CreativeSchema } from './creative.js';
import { EntityIdSchema } from './ids-and-times.js';

/**
 * The creatives of one run, approved together. One record per version, like the brief.
 */
export const CreativeSetSchema = z
  .object({
    id: EntityIdSchema,
    runId: EntityIdSchema,
    version: z.int().positive(),
    status: ApprovalStatusSchema,
    approvals: z.array(ApprovalRecordSchema),
    creatives: z.array(CreativeSchema).min(1),
  })
  .refine(
    (set) => new Set(set.creatives.map((creative) => creative.id)).size === set.creatives.length,
    { message: 'Creative ids are unique within a set', path: ['creatives'] },
  );
export type CreativeSet = z.infer<typeof CreativeSetSchema>;
