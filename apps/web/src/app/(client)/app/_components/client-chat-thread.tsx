'use client';

import { Bot, Clock, MessagesSquare, UserCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useClientChat } from './use-client-chat';

type ClientChatThreadProps = {
  /** Optional page heading shown inline with the handler status pill (full `/app/chat` page). */
  title?: string;
  /** Pins the quick prompts + composer to the bottom of the viewport (ChatGPT-style open canvas). */
  stickyComposer?: boolean;
  /** Extra classes on the outer container (e.g. `min-h-0 flex-1` inside the floating panel). */
  className?: string;
  /** Extra classes on the scrollable wrapper around `ConversationLog`. */
  logClassName?: string;
  /** Forwarded to `ChatComposer` so a caller can move focus to the message field. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
};

const QUICK_PROMPTS = ['status', 'budget', 'creatives'] as const;

/**
 * The workspace's conversation thread and composer, shared between `/app/chat` and the floating
 * mini chat so both stay in sync with the demo store.
 */
export function ClientChatThread({
  title,
  stickyComposer = false,
  className,
  logClassName,
  fieldRef,
}: ClientChatThreadProps) {
  const t = useTranslations('clientChat');
  const { chat, send, typing, start, starting } = useClientChat();

  if (chat.status === 'error') {
    return (
      <div className="flex flex-col gap-4">
        {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : null}
        <ErrorState message={t('loadError')} onRetry={chat.retry} />
      </div>
    );
  }
  // `null`: no workspace selected yet. A client always has one (the session picks their first
  // organisation), so this is only the moment before the session is read.
  if (chat.status === 'loading' || chat.data === null) {
    return (
      <div className="flex flex-col gap-4">
        {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : null}
        <LoadingState />
      </div>
    );
  }

  const { conversation, messages, staff } = chat.data;
  if (!conversation) {
    return (
      <div className="flex flex-col gap-4">
        {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : null}
        <EmptyState
          icon={MessagesSquare}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={
            <Button loading={starting} onClick={() => void start()}>
              {t('startChat')}
            </Button>
          }
        />
      </div>
    );
  }

  const assignedStaffName = conversation.assignedStaffId
    ? (staff.find((member) => member.id === conversation.assignedStaffId)?.name ??
      t('staffFallback'))
    : t('staffFallback');

  const statusPill = (
    <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
      {conversation.state === 'staff_handling' ? (
        <>
          <UserCheck aria-hidden="true" className="size-3.5 shrink-0 text-foreground" />
          <span>{t('handler.staff', { name: assignedStaffName })}</span>
        </>
      ) : conversation.state === 'waiting_for_staff' ? (
        <>
          <Clock aria-hidden="true" className="size-3.5 shrink-0" />
          <span>{t('handler.waiting')}</span>
        </>
      ) : (
        <>
          <Bot aria-hidden="true" className="size-3.5 shrink-0 text-foreground" />
          <span>{t('handler.ai')}</span>
        </>
      )}
    </div>
  );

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

  const composerDock = (
    <div
      className={cn(
        'flex flex-col gap-3',
        stickyComposer
          ? 'sticky bottom-0 z-10 -mx-4 bg-gradient-to-t from-background via-background to-transparent px-4 pt-6 pb-2'
          : logClassName
            ? 'border-t border-border pt-3'
            : undefined,
      )}
    >
      {conversation.state === 'ai_handling' && !typing ? (
        <fieldset className="flex flex-wrap gap-2 border-0 p-0">
          <legend className="sr-only">{t('quickPromptsLabel')}</legend>
          {QUICK_PROMPTS.map((key) => {
            const promptText = t(`quickPrompts.${key}`);
            return (
              <Button
                key={key}
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => void send(promptText)}
              >
                {promptText}
              </Button>
            );
          })}
        </fieldset>
      ) : null}

      <ChatComposer
        label={t('composerLabel')}
        placeholder={t('composerPlaceholder')}
        onSend={send}
        fieldRef={fieldRef}
        allowAttachments
      />
    </div>
  );

  return (
    <div className={cn('flex flex-col gap-6', className)}>
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {statusPill}
        </div>
      ) : (
        statusPill
      )}

      {logClassName ? (
        // Keyboard-focusable scroll container so WCAG 2.1.1 / axe scrollable-region-focusable pass.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region requires keyboard focus
        <div tabIndex={0} className={logClassName}>
          {log}
        </div>
      ) : (
        <div className="pb-4">{log}</div>
      )}

      {composerDock}
    </div>
  );
}
