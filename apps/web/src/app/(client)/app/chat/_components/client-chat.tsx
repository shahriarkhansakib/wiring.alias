'use client';

import { ArrowLeft, Bot, Building2, Clock, MessagesSquare, Search, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { readClientReturnPath, returnLabelKeyFor } from '@/lib/client-inbox-return';
import { initialsOf } from '@/lib/initials';
import { cn } from '@/lib/utils';
import { useClientChat } from '../../_components/use-client-chat';

const QUICK_PROMPTS = ['status', 'budget', 'creatives'] as const;

const STATE_DOT = {
  waiting_for_staff: 'bg-warning',
  staff_handling: 'bg-info',
  ai_handling: 'bg-success',
  not_started: 'bg-muted-foreground/50',
} as const;

/**
 * Two-panel Client Inbox (`/app/chat`) backed by the real Conversations REST API:
 * left panel lists the signed-in client's workspaces with live state and latest message preview,
 * and the main panel renders the active workspace's thread or an empty state until started.
 */
export function ClientChat({ title }: { title: string }) {
  const t = useTranslations('clientChat');
  const format = useFormatter();
  const searchId = useId();

  const { chat, retry, send, start, starting, typing, pending, selectOrganisation } = useClientChat(
    { loadAllOrganisations: true },
  );
  const [returnPath, setReturnPath] = useState('/app');
  const [search, setSearch] = useState('');
  const [mobileShowList, setMobileShowList] = useState(false);

  useEffect(() => {
    setReturnPath(readClientReturnPath());
  }, []);

  const returnLabel = t(`returnTo.${returnLabelKeyFor(returnPath)}`);

  const headerBar = (count?: number) => (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
      <div className="flex items-center gap-2.5">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {count !== undefined ? (
          <Badge variant="neutral">{t('campaignCount', { count })}</Badge>
        ) : null}
      </div>
      <Link href={returnPath} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
        <ArrowLeft aria-hidden="true" />
        <span>{returnLabel}</span>
      </Link>
    </div>
  );

  if (chat.status === 'error') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar()}
        <div className="px-4 py-6 sm:px-6">
          <ErrorState message={t('loadError')} onRetry={retry} />
        </div>
      </div>
    );
  }

  if (chat.status === 'loading') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar()}
        <div className="px-4 py-6 sm:px-6">
          <LoadingState />
        </div>
      </div>
    );
  }

  if (chat.status === 'no_workspace') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar(0)}
        <div className="flex flex-1 items-center justify-center p-6">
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
      </div>
    );
  }

  const { selectedOrganisationId, entries, activeEntry } = chat;
  const query = search.trim().toLowerCase();
  const filteredEntries =
    query.length === 0
      ? entries
      : entries.filter(
          (entry) =>
            entry.organisation.name.toLowerCase().includes(query) ||
            (entry.lastMessage?.text.toLowerCase().includes(query) ?? false),
        );

  const activeConversation = activeEntry.conversation;
  const activeDisplayState = activeEntry.displayState;

  function handleSelectWorkspace(organisationId: string) {
    setMobileShowList(false);
    if (organisationId !== selectedOrganisationId) {
      selectOrganisation(organisationId);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
      {headerBar(entries.length)}

      {/* Two-Panel Body: Left Workspace List + Main Chat Thread */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Panel 1: Workspace Conversation List */}
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col lg:border-r lg:border-border',
            !mobileShowList && activeEntry ? 'hidden lg:flex' : 'flex',
          )}
        >
          <div className="shrink-0 border-b border-border px-3 py-3">
            <div className="relative">
              <Label htmlFor={searchId} className="sr-only">
                {t('searchLabel')}
              </Label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id={searchId}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('searchPlaceholder')}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <nav
            aria-label={t('listLabel')}
            className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto p-2"
          >
            {filteredEntries.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                {t('noSearchResults')}
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {filteredEntries.map((entry) => {
                  const isSelected = activeEntry.organisation.id === entry.organisation.id;
                  const stateKey = entry.displayState;
                  const timeLabel = entry.lastMessage
                    ? format.dateTime(new Date(entry.lastMessage.sentAt), {
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : null;

                  return (
                    <li key={entry.organisation.id}>
                      <button
                        type="button"
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => handleSelectWorkspace(entry.organisation.id)}
                        className={cn(
                          'flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                          isSelected && 'bg-accent text-accent-foreground',
                        )}
                      >
                        <Avatar size="sm" aria-hidden="true" className="mt-0.5 shrink-0">
                          <AvatarFallback>{initialsOf(entry.organisation.name)}</AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {entry.organisation.name}
                            </span>
                            {timeLabel ? (
                              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                {timeLabel}
                              </span>
                            ) : null}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {entry.lastMessage ? entry.lastMessage.text : t('noMessages')}
                          </p>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              aria-hidden="true"
                              className={cn('size-1.5 shrink-0 rounded-full', STATE_DOT[stateKey])}
                            />
                            <span className="truncate">{t(`state.${stateKey}`)}</span>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </nav>
        </div>

        {/* Panel 2: Main Conversation Canvas */}
        <section
          aria-labelledby="active-campaign-chat"
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:h-full',
            mobileShowList ? 'hidden lg:flex' : 'flex',
          )}
        >
          {/* Single-row h-14 Conversation Header */}
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              {entries.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('backToList')}
                  onClick={() => setMobileShowList(true)}
                  className="-ml-2 size-8 shrink-0 lg:hidden"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                </Button>
              ) : null}
              <Avatar size="sm" aria-hidden="true" className="shrink-0">
                <AvatarFallback>{initialsOf(activeEntry.organisation.name)}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col">
                <h2
                  id="active-campaign-chat"
                  className="truncate text-sm leading-tight font-semibold text-foreground"
                >
                  {activeEntry.organisation.name}
                </h2>
                <span className="truncate text-xs text-muted-foreground">
                  {t(`state.${activeDisplayState}`)}
                </span>
              </div>
            </div>

            {activeConversation && activeDisplayState !== 'not_started' ? (
              <div className="hidden shrink-0 items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs text-muted-foreground sm:inline-flex">
                {activeDisplayState === 'staff_handling' ? (
                  <>
                    <UserCheck aria-hidden="true" className="size-3.5 shrink-0 text-info" />
                    <span>{t('handler.staffUnnamed')}</span>
                  </>
                ) : activeDisplayState === 'waiting_for_staff' ? (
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
            ) : null}
          </div>

          {activeConversation ? (
            <>
              {/* Scrollable Message Log */}
              <div
                // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region requires keyboard focus
                tabIndex={0}
                className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6"
              >
                <ConversationLog
                  messages={activeEntry.messages}
                  label={t('logLabel')}
                  names={{
                    client: t('you'),
                    ai: t('alias'),
                    staff: () => t('staffFallback'),
                  }}
                  typing={typing}
                />
              </div>

              {/* Pinned Bottom Composer Dock */}
              <div className="flex shrink-0 flex-col gap-2.5 border-t border-border/60 bg-background/80 px-4 pt-3 pb-3 lg:px-6">
                {activeConversation.state === 'ai_handling' && !typing ? (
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
                          disabled={pending}
                          className="h-7 rounded-full px-3 text-xs"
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
                  onSend={(text) => send(text, activeEntry.organisation.id)}
                  allowAttachments
                />
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={MessagesSquare}
                title={t('emptyTitle')}
                description={t('emptyDescription')}
                action={
                  <Button
                    loading={starting}
                    onClick={() => void start(activeEntry.organisation.id)}
                  >
                    {t('startChat')}
                  </Button>
                }
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
