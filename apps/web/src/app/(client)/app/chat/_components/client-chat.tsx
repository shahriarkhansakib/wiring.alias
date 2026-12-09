'use client';

import { ClientChatThread } from '../../_components/client-chat-thread';

/**
 * The client's conversation with Alias (`/app/chat`), the intake continued (D7). While the AI
 * handles it, Alias answers with one canned reply; once staff take over, the AI is silent and
 * staff messages (from the inbox, in any tab) appear here as the store updates.
 */
export function ClientChat({ title }: { title: string }) {
  return <ClientChatThread title={title} stickyComposer />;
}
