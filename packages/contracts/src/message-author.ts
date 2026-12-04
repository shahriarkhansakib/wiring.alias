import { z } from 'zod';

/**
 * Who wrote a chat message. A conversation is handled by a human or the AI, and staff can take
 * over at any moment, so the inbox must always tell `ai` and `staff` apart.
 *
 * - `client`: the client (or a visitor who has not signed up yet).
 * - `ai`: Alias's AI agent, speaking for Alias.
 * - `staff`: an Alias staff member, speaking for Alias.
 * - `system`: an event in the conversation, not a person ("Afridi took over the conversation").
 */
export const MessageAuthorSchema = z
  .enum(['client', 'ai', 'staff', 'system'])
  .describe('Who wrote a chat message: the client, the AI, a staff member or the system');
export type MessageAuthor = z.infer<typeof MessageAuthorSchema>;
