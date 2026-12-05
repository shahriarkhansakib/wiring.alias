import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';
import { MessageAuthorSchema } from './message-author.js';

/**
 * One chat message. `staffId` names the staff member when `author` is `staff` and is `null`
 * otherwise. `quickReplies` are the answers offered under an AI question in the intake; empty
 * for every other message.
 */
export const MessageSchema = z
  .object({
    id: EntityIdSchema,
    conversationId: EntityIdSchema,
    author: MessageAuthorSchema,
    staffId: EntityIdSchema.nullable().describe('The staff author; null unless author is staff'),
    text: NonBlankTextSchema.describe('Plain text; line breaks are kept'),
    sentAt: IsoDateTimeSchema,
    quickReplies: z
      .array(NonBlankTextSchema)
      .describe('Answers the client can pick (AI messages in the intake); empty otherwise'),
  })
  .refine((message) => (message.author === 'staff') === (message.staffId !== null), {
    message: 'staffId is required for a staff message and must be null for any other author',
    path: ['staffId'],
  })
  .refine((message) => message.author === 'ai' || message.quickReplies.length === 0, {
    message: 'Only AI messages offer quick replies',
    path: ['quickReplies'],
  });
export type Message = z.infer<typeof MessageSchema>;
