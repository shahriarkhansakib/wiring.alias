'use client';

import type { Message } from '@alias/contracts';
import { useEffect, useRef } from 'react';
import { ChatBubble, type ChatViewer } from '@/components/chat-bubble';
import { TypingIndicator } from '@/components/typing-indicator';

type ConversationLogProps = {
  messages: Message[];
  /** The log's accessible name ("Conversation with Alias"). */
  label: string;
  /** The names on the bubbles, already translated: "You", "Alias", the staff member's name. */
  names: { client: string; ai: string; staff: (staffId: string | null) => string };
  /** Show "Alias is typing…" under the last message. */
  typing: boolean;
  /** Whose side is "mine": the client (`/chat`, `/app/chat`) or staff (`/admin/inbox`). */
  viewer?: ChatViewer;
};

/**
 * A conversation as the client (`/chat`, `/app/chat`) or staff (`/admin/inbox`) see it: the
 * messages in a `role="log"` list, so screen readers announce new ones politely, and the typing
 * indicator below. A screen part shared by three routes, not a catalogue component: it only
 * arranges `ChatBubble`s.
 */
export function ConversationLog({
  messages,
  label,
  names,
  typing,
  viewer = 'client',
}: ConversationLogProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const initialCountRef = useRef<number | null>(null);
  // Staff see handoff/takeover system events; clients only see actual conversation messages.
  const visibleMessages =
    viewer === 'client' ? messages.filter((message) => message.author !== 'system') : messages;

  // Keep the newest message in view without yanking the outer page scroll on initial navigation.
  useEffect(() => {
    const end = endRef.current;
    if (!end) return;
    if (initialCountRef.current === null) {
      initialCountRef.current = visibleMessages.length;
      // Inside a dedicated scroll container (e.g., floating chat or inbox), jump to the bottom
      // of that container only — never scroll the outer window.
      let parent = end.parentElement;
      while (parent) {
        const overflowY = getComputedStyle(parent).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          parent.scrollTop = parent.scrollHeight;
          return;
        }
        parent = parent.parentElement;
      }
      return;
    }

    if (visibleMessages.length > initialCountRef.current || typing) {
      initialCountRef.current = visibleMessages.length;
      let parent = end.parentElement;
      while (parent) {
        const overflowY = getComputedStyle(parent).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          parent.scrollTop = parent.scrollHeight;
          return;
        }
        parent = parent.parentElement;
      }
      end.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [visibleMessages.length, typing]);

  function nameOf(message: Message): string {
    if (message.author === 'client') return names.client;
    if (message.author === 'ai') return names.ai;
    if (message.author === 'staff') return names.staff(message.staffId);
    return '';
  }

  return (
    <div className="flex flex-col gap-4">
      {/* The log role sits on a wrapper: on the <ol> itself it would replace the list role and
          leave the <li>s outside any list. `role="log"` is polite by itself. */}
      <div role="log" aria-label={label}>
        <ol className="flex flex-col">
          {visibleMessages.map((message, index) => {
            const prev = index > 0 ? visibleMessages[index - 1] : undefined;
            const grouped =
              prev !== undefined &&
              message.author !== 'system' &&
              prev.author === message.author &&
              prev.staffId === message.staffId;
            return (
              <li
                key={message.id}
                className={index === 0 ? undefined : grouped ? 'mt-1.5' : 'mt-4'}
              >
                <ChatBubble
                  author={message.author}
                  authorName={nameOf(message)}
                  sentAt={message.sentAt}
                  text={message.text}
                  viewer={viewer}
                  grouped={grouped}
                />
              </li>
            );
          })}
        </ol>
      </div>
      {typing ? <TypingIndicator /> : null}
      <div ref={endRef} />
    </div>
  );
}
