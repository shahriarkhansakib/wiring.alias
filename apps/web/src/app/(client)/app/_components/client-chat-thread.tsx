'use client';

import {
  Bot,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessagesSquare,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { useClientChat } from './use-client-chat';

type ClientChatThreadProps = {
  /** Optional page heading shown inline with the handler status pill. */
  title?: string;
  /** Compact mode for the floating mini chat: quiet status line and single-row prompt chips. */
  compact?: boolean;
  /** Pins the quick prompts + composer to the bottom of the viewport. */
  stickyComposer?: boolean;
  /** Extra classes on the outer container (e.g. `min-h-0 flex-1` inside the floating panel). */
  className?: string;
  /** Extra classes on the scrollable wrapper around `ConversationLog`. */
  logClassName?: string;
  /** Forwarded to `ChatComposer` so a caller can move focus to the message field. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
};

const QUICK_PROMPTS = ['status', 'budget', 'creatives'] as const;

type QuickPromptsBarProps = {
  compact: boolean;
  disabled: boolean;
  onSelect: (text: string) => void;
};

function QuickPromptsBar({ compact, disabled, onSelect }: QuickPromptsBarProps) {
  const t = useTranslations('clientChat');
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    if (!compact) return;
    const el = scrollRef.current;
    if (!el) return;
    updateScrollEdges();
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [compact, updateScrollEdges]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (!compact) {
    return (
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
              disabled={disabled}
              className="rounded-full"
              onClick={() => onSelect(promptText)}
            >
              {promptText}
            </Button>
          );
        })}
      </fieldset>
    );
  }

  return (
    <fieldset className="relative min-w-0 border-0 p-0">
      <legend className="sr-only">{t('quickPromptsLabel')}</legend>
      <div
        ref={scrollRef}
        onScroll={updateScrollEdges}
        className="scrollbar-none flex gap-1.5 overflow-x-auto pb-0.5"
      >
        {QUICK_PROMPTS.map((key) => {
          const promptText = t(`quickPrompts.${key}`);
          return (
            <Button
              key={key}
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              className="h-7 shrink-0 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => onSelect(promptText)}
            >
              {promptText}
            </Button>
          );
        })}
      </div>

      {canScrollLeft ? (
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center bg-gradient-to-r from-card via-card/90 to-transparent pr-4">
          <button
            type="button"
            aria-label={t('scrollPromptsLeft')}
            onClick={() => scrollByAmount(-180)}
            className="pointer-events-auto flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      ) : null}

      {canScrollRight ? (
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-card via-card/90 to-transparent pl-4">
          <button
            type="button"
            aria-label={t('scrollPromptsRight')}
            onClick={() => scrollByAmount(180)}
            className="pointer-events-auto flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}

/**
 * The active workspace's conversation thread and composer, backed by the Conversations REST API
 * and shared with `FloatingChat`.
 */
export function ClientChatThread({
  title,
  compact = false,
  stickyComposer = false,
  className,
  logClassName,
  fieldRef,
}: ClientChatThreadProps) {
  const t = useTranslations('clientChat');
  const { chat, retry, send, start, starting, typing, pending } = useClientChat({
    loadAllOrganisations: false,
  });

  if (chat.status === 'error') {
    return (
      <div className="flex flex-col gap-4">
        {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : null}
        <ErrorState message={t('loadError')} onRetry={retry} />
      </div>
    );
  }

  if (chat.status === 'loading') {
    return (
      <div className="flex flex-col gap-4">
        {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : null}
        <LoadingState />
      </div>
    );
  }

  if (chat.status === 'no_workspace') {
    return (
      <div className="flex flex-col gap-4">
        {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : null}
        <EmptyState
          icon={Building2}
          title={t('noWorkspaceTitle')}
          description={t('noWorkspaceDescription')}
          action={
            <Link href="/app" className={buttonVariants()}>
              {t('createWorkspace')}
            </Link>
          }
        />
      </div>
    );
  }

  const { conversation, messages, displayState } = chat.activeEntry;
  if (!conversation || displayState === 'not_started') {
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

  const statusPill = compact ? (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          displayState === 'waiting_for_staff'
            ? 'bg-warning'
            : displayState === 'staff_handling'
              ? 'bg-info'
              : 'bg-success',
        )}
      />
      <span>
        {displayState === 'staff_handling'
          ? t('handler.staffUnnamed')
          : displayState === 'waiting_for_staff'
            ? t('handler.waiting')
            : t('handler.ai')}
      </span>
    </div>
  ) : (
    <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
      {displayState === 'staff_handling' ? (
        <>
          <UserCheck aria-hidden="true" className="size-3.5 shrink-0 text-info" />
          <span>{t('handler.staffUnnamed')}</span>
        </>
      ) : displayState === 'waiting_for_staff' ? (
        <>
          <Clock aria-hidden="true" className="size-3.5 shrink-0 text-warning" />
          <span>{t('handler.waiting')}</span>
        </>
      ) : (
        <>
          <Bot aria-hidden="true" className="size-3.5 shrink-0 text-success" />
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
        staff: () => t('staffFallback'),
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
        <QuickPromptsBar
          compact={compact}
          disabled={pending}
          onSelect={(text) => void send(text)}
        />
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
