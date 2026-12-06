import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';

/** Where Alias learned a fact. */
export const KnowledgeSourceSchema = z.enum(['chat', 'brief', 'campaign']);
export type KnowledgeSource = z.infer<typeof KnowledgeSourceSchema>;

/** One thing Alias knows about a client's business, for example its delivery area. */
export const KnowledgeFactSchema = z.object({
  id: EntityIdSchema,
  organisationId: EntityIdSchema,
  statement: NonBlankTextSchema,
  source: KnowledgeSourceSchema,
  learnedAt: IsoDateTimeSchema,
});
export type KnowledgeFact = z.infer<typeof KnowledgeFactSchema>;
