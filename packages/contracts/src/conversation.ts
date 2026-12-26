import { z } from 'zod';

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
