import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema } from './ids-and-times.js';

/** Where the conversation takes place. */
export const ConversationChannelSchema = z
  .enum(['website', 'whatsapp', 'messenger', 'instagram'])
  .describe('The channel the client is writing on');
export type ConversationChannel = z.infer<typeof ConversationChannelSchema>;

/**
 * Who is answering the client: the AI, a staff member who took over, or nobody yet (the client is
 * waiting for staff).
 */
export const ConversationStateSchema = z
  .enum(['ai_handling', 'staff_handling', 'waiting_for_staff'])
  .describe('Who answers the client right now');
export type ConversationState = z.infer<typeof ConversationStateSchema>;

/**
 * A chat between a client (or a visitor who has no account yet) and Alias. A visitor's intake
 * conversation has no organisation and no run until the email step.
 */
export const ConversationSchema = z.object({
  id: EntityIdSchema,
  organisationId: EntityIdSchema.nullable().describe('null for a visitor until the email step'),
  runId: EntityIdSchema.nullable().describe('The run this conversation started; null before it'),
  channel: ConversationChannelSchema,
  state: ConversationStateSchema,
  assignedStaffId: EntityIdSchema.nullable().describe(
    'The staff member who took over; null while nobody has',
  ),
});
export type Conversation = z.infer<typeof ConversationSchema>;

/** When a staff member last read a conversation (per staff member, for inbox unread badges). */
export const ConversationReadSchema = z.object({
  conversationId: EntityIdSchema,
  staffId: EntityIdSchema,
  lastReadAt: IsoDateTimeSchema.describe('Last time this staff member opened or saw the thread'),
});
export type ConversationRead = z.infer<typeof ConversationReadSchema>;
