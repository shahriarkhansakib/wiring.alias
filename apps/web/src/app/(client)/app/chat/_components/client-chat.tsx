'use client';

import { MessagesSquare } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import {
  getConversationStaff,
  getMessages,
  getOrganisationConversation,
  sendMessage,
} from '@/lib/data/conversations';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** The selected workspace's conversation, its messages and the staff in it. */
async function readClientChat() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  const conversation = await getOrganisationConversation(selectedOrganisationId);
  if (!conversation) return { conversation: null, messages: [], staff: [] };
  const [messages, staff] = await Promise.all([
    getMessages(conversation.id),
    getConversationStaff(conversation.id),
  ]);
  return { conversation, messages, staff };
}

/**
 * The client's conversation with Alias (`/app/chat`), the intake continued (D7). While the AI
 * handles it, Alias answers with one canned reply; once staff take over, the AI is silent and
 * staff messages (from the inbox, in any tab) appear here as the store updates.
 */
export function ClientChat() {
  const t = useTranslations('clientChat');
  const chat = useDemoQuery(readClientChat, []);
  // Sends waiting for the AI's answer: a count, so the typing indicator stays until the last.
  const [pendingSends, setPendingSends] = useState(0);

  if (chat.status === 'error') return <ErrorState message={t('loadError')} onRetry={chat.retry} />;
  // `null`: no workspace selected yet. A client always has one (the session picks their first
  // organisation), so this is only the moment before the session is read.
  if (chat.status === 'loading' || chat.data === null) return <LoadingState />;

  const { conversation, messages, staff } = chat.data;
  if (!conversation) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title={t('emptyTitle')}
        description={t('emptyDescription')}
      />
    );
  }

  async function send(text: string) {
    if (!conversation) return;
    setPendingSends((count) => count + 1);
    try {
      await sendMessage({ conversationId: conversation.id, text });
    } catch (error) {
      toast.error(t('sendError'));
      throw error;
    } finally {
      setPendingSends((count) => count - 1);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ConversationLog
        messages={messages}
        label={t('logLabel')}
        names={{
          client: t('you'),
          ai: t('alias'),
          staff: (id) => staff.find((member) => member.id === id)?.name ?? t('staffFallback'),
        }}
        typing={pendingSends > 0 && conversation.state === 'ai_handling'}
      />
      <ChatComposer
        label={t('composerLabel')}
        placeholder={t('composerPlaceholder')}
        onSend={send}
      />
    </div>
  );
}
