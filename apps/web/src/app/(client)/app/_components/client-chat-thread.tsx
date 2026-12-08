'use client';

import { MessagesSquare } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { cn } from '@/lib/utils';
import { useClientChat } from './use-client-chat';

type ClientChatThreadProps = {
  /** Extra classes on the outer container (e.g. `min-h-0 flex-1` inside the floating panel). */
  className?: string;
  /** Extra classes on the scrollable wrapper around `ConversationLog`. */
  logClassName?: string;
  /** Forwarded to `ChatComposer` so a caller can move focus to the message field. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
};

/**
 * The workspace's conversation thread and composer, shared between `/app/chat` and the floating
 * mini chat so both stay in sync with the demo store.
 */
export function ClientChatThread({ className, logClassName, fieldRef }: ClientChatThreadProps) {
  const t = useTranslations('clientChat');
  const { chat, send, typing } = useClientChat();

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

  const log = (
    <ConversationLog
      messages={messages}
      label={t('logLabel')}
      names={{
        client: t('you'),
        ai: t('alias'),
        staff: (id) => staff.find((member) => member.id === id)?.name ?? t('staffFallback'),
      }}
      typing={typing}
    />
  );

  return (
    <div className={cn('flex flex-col gap-6', className)}>
      {logClassName ? (
        // Keyboard-focusable scroll container so WCAG 2.1.1 / axe scrollable-region-focusable pass.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region requires keyboard focus
        <div tabIndex={0} className={logClassName}>
          {log}
        </div>
      ) : (
        log
      )}
      <ChatComposer
        label={t('composerLabel')}
        placeholder={t('composerPlaceholder')}
        onSend={send}
        fieldRef={fieldRef}
        className={logClassName ? 'border-t border-border pt-3' : undefined}
      />
    </div>
  );
}
