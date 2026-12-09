'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  getConversationStaff,
  getMessages,
  getOrganisationConversation,
  sendMessage,
  startClientConversation,
} from '@/lib/data/conversations';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** The selected workspace's conversation, its messages and the staff in it. */
export async function readClientChat() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  const conversation = await getOrganisationConversation(selectedOrganisationId);
  if (!conversation) {
    return { organisationId: selectedOrganisationId, conversation: null, messages: [], staff: [] };
  }
  const [messages, staff] = await Promise.all([
    getMessages(conversation.id),
    getConversationStaff(conversation.id),
  ]);
  return { organisationId: selectedOrganisationId, conversation, messages, staff };
}

/**
 * Shared client conversation query, send handler and typing state for `/app/chat` and the
 * floating mini chat.
 */
export function useClientChat() {
  const t = useTranslations('clientChat');
  const chat = useDemoQuery(readClientChat, []);
  // Sends waiting for the AI's answer: a count, so the typing indicator stays until the last.
  const [pendingSends, setPendingSends] = useState(0);
  const [starting, setStarting] = useState(false);

  const conversation = chat.status === 'success' ? (chat.data?.conversation ?? null) : null;
  const organisationId = chat.status === 'success' ? (chat.data?.organisationId ?? null) : null;
  const typing = pendingSends > 0 && conversation?.state === 'ai_handling';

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

  async function start() {
    if (!organisationId || starting) return;
    setStarting(true);
    try {
      await startClientConversation({ organisationId });
    } catch {
      toast.error(t('startError'));
    } finally {
      setStarting(false);
    }
  }

  return { chat, send, typing, start, starting };
}
