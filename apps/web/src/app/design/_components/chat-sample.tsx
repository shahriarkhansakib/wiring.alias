'use client';

import type { MessageAuthor } from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { ChatBubble, type ChatViewer } from '@/components/chat-bubble';
import { TypingIndicator } from '@/components/typing-indicator';

/**
 * A short sample conversation. Rendered as a client component on purpose, so the chat times are
 * formatted on the server and again in the browser, and a time-zone mismatch would show up as a
 * hydration error. The times are 09:05–09:09 UTC, which is 3:05–3:09 PM in Dhaka.
 */
/** Keys under `design.chat.messages` in messages/en.json. */
type SampleMessage = 'client' | 'ai' | 'system' | 'staff' | 'longUrl';

const MESSAGES: { author: MessageAuthor; message: SampleMessage; sentAt: string }[] = [
  { author: 'client', message: 'client', sentAt: '2026-03-14T09:05:00Z' },
  { author: 'ai', message: 'ai', sentAt: '2026-03-14T09:06:00Z' },
  { author: 'system', message: 'system', sentAt: '2026-03-14T09:07:00Z' },
  { author: 'staff', message: 'staff', sentAt: '2026-03-14T09:08:00Z' },
  { author: 'staff', message: 'longUrl', sentAt: '2026-03-14T09:09:00Z' },
];

export function ChatSample({ viewer }: { viewer: ChatViewer }) {
  const t = useTranslations('design.chat');

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border p-4">
      <h3 className="text-sm font-medium">{t(viewer === 'client' ? 'clientView' : 'staffView')}</h3>
      {MESSAGES.map(({ author, message, sentAt }) => (
        <ChatBubble
          key={sentAt}
          author={author}
          authorName={author === 'system' ? '' : t(`names.${author}`)}
          sentAt={sentAt}
          text={t(`messages.${message}`)}
          viewer={viewer}
        />
      ))}
      <TypingIndicator />
    </div>
  );
}
