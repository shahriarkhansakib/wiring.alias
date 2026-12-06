'use client';

import type { Message } from '@alias/contracts';
import { useEffect, useRef } from 'react';
import { ChatBubble } from '@/components/chat-bubble';
import { TypingIndicator } from '@/components/typing-indicator';

type ConversationLogProps = {
  messages: Message[];
  /** The log's accessible name ("Conversation with Alias"). */
  label: string;
  /** The names on the bubbles, already translated: "You", "Alias", the staff member's name. */
  names: { client: string; ai: string; staff: (staffId: string | null) => string };
  /** Show "Alias is typing…" under the last message. */
  typing: boolean;
};

/**
 * A conversation as the client sees it (`/chat` and `/app/chat`): the messages in a `role="log"`
 * list, so screen readers announce new ones politely, and the typing indicator below. A screen
 * part shared by two routes, not a catalogue component: it only arranges `ChatBubble`s.
 */
export function ConversationLog({ messages, label, names, typing }: ConversationLogProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    if (messages.length > 0 || typing) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, typing]);

  function nameOf(message: Message): string {
    if (message.author === 'client') return names.client;
    if (message.author === 'ai') return names.ai;
    if (message.author === 'staff') return names.staff(message.staffId);
    return '';
  }

  return (
    <div className="flex flex-col gap-4">
      <ol role="log" aria-label={label} aria-live="polite" className="flex flex-col gap-4">
        {messages.map((message) => (
          <li key={message.id}>
            <ChatBubble
              author={message.author}
              authorName={nameOf(message)}
              sentAt={message.sentAt}
              text={message.text}
              viewer="client"
            />
          </li>
        ))}
      </ol>
      {typing ? <TypingIndicator /> : null}
      <div ref={endRef} />
    </div>
  );
}
