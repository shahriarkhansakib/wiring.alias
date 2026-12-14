'use client';

import type { ClientOrganisation, Conversation, Message } from '@alias/contracts';
import { ArrowLeft, Bot, Clock, MessagesSquare, Search, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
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
import {
  type ConversationStaff,
  getConversationStaff,
  getMessages,
  getOrganisationConversation,
  sendMessage,
  startClientConversation,
} from '@/lib/data/conversations';
import { listClientsFor } from '@/lib/data/organisations';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { cn } from '@/lib/utils';

type CampaignInboxEntry = {
  organisation: ClientOrganisation;
  conversation: Conversation | null;
  messages: Message[];
  lastMessage: Message | null;
  staff: ConversationStaff[];
};

const QUICK_PROMPTS = ['status', 'budget', 'creatives'] as const;

const STATE_DOT = {
  waiting_for_staff: 'bg-warning',
  staff_handling: 'bg-info',
  ai_handling: 'bg-success',
  not_started: 'bg-muted-foreground/50',
} as const;

async function readClientInbox() {
  const [session, organisations] = await Promise.all([getSession(), listClientsFor()]);
  const entries: CampaignInboxEntry[] = await Promise.all(
    organisations.map(async (organisation) => {
      const conversation = await getOrganisationConversation(organisation.id);
      if (!conversation) {
        return {
          organisation,
          conversation: null,
          messages: [],
          lastMessage: null,
          staff: [],
        };
      }
      const [messages, staff] = await Promise.all([
        getMessages(conversation.id),
        getConversationStaff(conversation.id),
      ]);
      const lastMessage =
        messages.filter((message) => message.author !== 'system').at(-1) ?? messages.at(-1) ?? null;
      return { organisation, conversation, messages, lastMessage, staff };
    }),
  );

  const selectedOrganisationId =
    session.selectedOrganisationId ?? entries[0]?.organisation.id ?? null;

  return { selectedOrganisationId, entries };
}

/**
 * Two-panel Client Inbox (`/app/chat`): left panel lists the client's campaign conversations
 * (with search, avatars, previews, timestamps, and live handler status), and the main panel
 * displays the active thread and pinned composer — modeled after the Admin Inbox without the
 * right-hand details inspector or external channel filters.
 */
export function ClientChat({ title }: { title: string }) {
  const t = useTranslations('clientChat');
  const format = useFormatter();
  const searchId = useId();

  const inbox = useDemoQuery(readClientInbox, []);
  const [returnPath, setReturnPath] = useState('/app');
  const [search, setSearch] = useState('');
  const [mobileShowList, setMobileShowList] = useState(false);
  const [pendingSends, setPendingSends] = useState(0);
  const [starting, setStarting] = useState(false);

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

  if (inbox.status === 'error') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar()}
        <div className="px-4 py-6 sm:px-6">
          <ErrorState message={t('loadError')} onRetry={inbox.retry} />
        </div>
      </div>
    );
  }

  if (inbox.status === 'loading') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar()}
        <div className="px-4 py-6 sm:px-6">
          <LoadingState />
        </div>
      </div>
    );
  }

  const { selectedOrganisationId, entries } = inbox.data;
  const query = search.trim().toLowerCase();
  const filteredEntries =
    query.length === 0
      ? entries
      : entries.filter(
          (entry) =>
            entry.organisation.name.toLowerCase().includes(query) ||
            entry.organisation.industry.toLowerCase().includes(query) ||
            entry.organisation.city.toLowerCase().includes(query) ||
            (entry.lastMessage?.text.toLowerCase().includes(query) ?? false),
        );

  const activeEntry =
    entries.find((entry) => entry.organisation.id === selectedOrganisationId) ?? entries[0] ?? null;

  const activeConversation = activeEntry?.conversation ?? null;
  const typing = pendingSends > 0 && activeConversation?.state === 'ai_handling';

  async function handleSelectCampaign(organisationId: string) {
    setMobileShowList(false);
    if (organisationId !== selectedOrganisationId) {
      await selectOrganisation({ organisationId });
    }
  }

  async function handleSend(text: string) {
    if (!activeConversation) return;
    setPendingSends((count) => count + 1);
    try {
      await sendMessage({ conversationId: activeConversation.id, text });
    } catch (error) {
      toast.error(t('sendError'));
      throw error;
    } finally {
      setPendingSends((count) => count - 1);
    }
  }

  async function handleStart() {
    if (!activeEntry || starting) return;
    setStarting(true);
    try {
      await startClientConversation({ organisationId: activeEntry.organisation.id });
    } catch {
      toast.error(t('startError'));
    } finally {
      setStarting(false);
    }
  }

  const assignedStaffName = activeConversation?.assignedStaffId
    ? (activeEntry?.staff.find((member) => member.id === activeConversation.assignedStaffId)
        ?.name ?? t('staffFallback'))
    : t('staffFallback');

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
      {headerBar(entries.length)}

      {/* Two-Panel Body: Left Campaign List + Main Chat Thread */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Panel 1: Campaign Conversation List */}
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
                  const isSelected = activeEntry?.organisation.id === entry.organisation.id;
                  const stateKey = entry.conversation?.state ?? 'not_started';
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
                        onClick={() => void handleSelectCampaign(entry.organisation.id)}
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
          {activeEntry ? (
            <>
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
                      {activeEntry.organisation.industry} · {activeEntry.organisation.city}
                    </span>
                  </div>
                </div>

                {activeConversation ? (
                  <div className="hidden shrink-0 items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs text-muted-foreground sm:inline-flex">
                    {activeConversation.state === 'staff_handling' ? (
                      <>
                        <UserCheck aria-hidden="true" className="size-3.5 shrink-0 text-info" />
                        <span>{t('handler.staff', { name: assignedStaffName })}</span>
                      </>
                    ) : activeConversation.state === 'waiting_for_staff' ? (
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
                        staff: (id) =>
                          activeEntry.staff.find((member) => member.id === id)?.name ??
                          t('staffFallback'),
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
                              className="h-7 rounded-full px-3 text-xs"
                              onClick={() => void handleSend(promptText)}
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
                      onSend={handleSend}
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
                      <Button loading={starting} onClick={() => void handleStart()}>
                        {t('startChat')}
                      </Button>
                    }
                  />
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
