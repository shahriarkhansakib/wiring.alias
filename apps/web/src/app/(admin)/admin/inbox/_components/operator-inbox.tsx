'use client';

import type {
  Brief,
  Campaign,
  ClientOrganisation,
  Conversation,
  Message,
  MetaConnection,
} from '@alias/contracts';
import {
  ArrowLeft,
  Building2,
  FileText,
  Globe,
  Megaphone,
  MessagesSquare,
  PanelRight,
  Search,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { getBrief } from '@/lib/data/briefs';
import { getCampaignForRun } from '@/lib/data/campaigns';
import {
  getConversationStaff,
  getMessages,
  handBackConversation,
  listConversations,
  sendMessage,
  takeOverConversation,
} from '@/lib/data/conversations';
import { getMetaConnection } from '@/lib/data/meta';
import { listClientsFor } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { cn } from '@/lib/utils';

type InboxFilter = 'all' | 'waiting_for_staff' | 'ai_handling' | 'staff_handling';

/** Waiting for staff first (the work), then the ones staff answer, then the AI's. */
const STATE_ORDER: Record<Conversation['state'], number> = {
  waiting_for_staff: 0,
  staff_handling: 1,
  ai_handling: 2,
};

const STATE_BADGE = {
  waiting_for_staff: 'warning',
  staff_handling: 'info',
  ai_handling: 'neutral',
} as const;

const STATE_DOT = {
  waiting_for_staff: 'bg-warning',
  staff_handling: 'bg-info',
  ai_handling: 'bg-muted-foreground/60',
} as const;

type ConversationListEntry = {
  conversation: Conversation;
  lastMessage: Message | null;
};

/** The list with real last messages, the selected conversation, and full client context. */
async function readInbox(selectedId: string | null) {
  const [session, listed, clients] = await Promise.all([
    getSession(),
    listConversations(),
    listClientsFor(),
  ]);
  const sorted = listed.toSorted((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  const allMessages = await Promise.all(sorted.map((c) => getMessages(c.id)));
  const entries: ConversationListEntry[] = sorted.map((conversation, index) => {
    const thread = allMessages[index] ?? [];
    const lastNonSystem =
      thread.filter((m) => m.author !== 'system').at(-1) ?? thread.at(-1) ?? null;
    return { conversation, lastMessage: lastNonSystem };
  });

  // An unknown id, or one the persona may not see, is never in the list: show the first instead.
  const selectedIndex = Math.max(
    0,
    entries.findIndex((entry) => entry.conversation.id === selectedId),
  );
  const selectedEntry = entries[selectedIndex] ?? null;
  if (!selectedEntry) {
    return { meId: session.persona?.id ?? null, entries, clients, open: null };
  }

  const selected = selectedEntry.conversation;
  const organisation = clients.find((client) => client.id === selected.organisationId) ?? null;
  const run = organisation ? await getCurrentRun(organisation.id) : null;
  const [staff, brief, meta, campaign] = await Promise.all([
    getConversationStaff(selected.id),
    run ? getBrief(run.id) : null,
    organisation ? getMetaConnection(organisation.id) : null,
    run ? getCampaignForRun(run.id) : null,
  ]);
  const messages = allMessages[selectedIndex] ?? [];

  return {
    meId: session.persona?.id ?? null,
    entries,
    clients,
    open: { conversation: selected, organisation, messages, staff, brief, meta, campaign },
  };
}

/**
 * Production-grade three-panel Operator Inbox:
 * - Panel 1 (left): Searchable, filterable conversation list with avatars, real last-message
 *   previews, timestamps, and live ownership indicators.
 * - Panel 2 (center): Clean Intercom/Linear-inspired conversation header with synchronized
 *   AI/human handoff controls, grouped scrollable message thread, and pinned composer.
 * - Panel 3 (right on xl+, Sheet drawer on tablet/mobile): Structured Client Details inspector.
 */
export function OperatorInbox({ selectedId }: { selectedId: string | null }) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const switchId = useId();
  const helpId = useId();
  const searchId = useId();

  const [switching, setSwitching] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(selectedId));
  const [detailsOpen, setDetailsOpen] = useState(false);

  const inbox = useDemoQuery(() => readInbox(selectedId), [selectedId]);

  if (inbox.status === 'loading') {
    return (
      <div className="flex flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <LoadingState />
      </div>
    );
  }
  if (inbox.status === 'error') {
    return (
      <div className="flex flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <ErrorState message={t('loadError')} onRetry={inbox.retry} />
      </div>
    );
  }

  const { meId, entries, clients, open } = inbox.data;
  if (!open) {
    return (
      <div className="flex flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <EmptyState
          icon={MessagesSquare}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      </div>
    );
  }

  const nameOf = (conversation: Conversation) =>
    clients.find((client) => client.id === conversation.organisationId)?.name ??
    labels('newVisitor');

  const { conversation, organisation, messages, staff, brief, meta, campaign } = open;
  const clientName = nameOf(conversation);
  const staffName = (id: string | null) =>
    id === meId ? t('you') : (staff.find((member) => member.id === id)?.name ?? t('staffFallback'));

  const answering = conversation.state === 'staff_handling';
  const answeringIsMe = answering && conversation.assignedStaffId === meId;
  let switchLabel: string;
  if (answeringIsMe) switchLabel = t('switch.you');
  else if (answering) {
    switchLabel = t('switch.other', { name: staffName(conversation.assignedStaffId) });
  } else if (conversation.state === 'waiting_for_staff') {
    switchLabel = t('switch.waiting');
  } else {
    switchLabel = t('switch.ai');
  }

  let disabledReason: string | undefined;
  if (!answering) disabledReason = t('composerDisabled');
  else if (!answeringIsMe) {
    disabledReason = t('composerDisabledOther', {
      name: staffName(conversation.assignedStaffId),
    });
  }

  const queryText = search.trim().toLowerCase();
  const filteredEntries = entries.filter(({ conversation: item, lastMessage }) => {
    if (filter !== 'all' && item.state !== filter) return false;
    if (!queryText) return true;
    const itemName = nameOf(item).toLowerCase();
    const preview = lastMessage?.text.toLowerCase() ?? '';
    return itemName.includes(queryText) || preview.includes(queryText);
  });

  async function toggleTakeover(takeOver: boolean) {
    setSwitching(true);
    try {
      if (takeOver) {
        await takeOverConversation({ conversationId: conversation.id });
        toast.success(t('takeOverDone'));
      } else {
        await handBackConversation({ conversationId: conversation.id });
        toast.success(t('handBackDone'));
      }
    } catch {
      toast.error(t('switchError'));
    } finally {
      setSwitching(false);
    }
  }

  async function send(text: string) {
    try {
      await sendMessage({ conversationId: conversation.id, text });
    } catch (error) {
      toast.error(t('sendError'));
      throw error;
    }
  }

  const handlerSummary =
    conversation.state === 'staff_handling'
      ? staffName(conversation.assignedStaffId)
      : conversation.state === 'ai_handling'
        ? t('alias')
        : labels('unassigned');

  const detailsContent = (
    <ClientDetailsContent
      organisation={organisation}
      conversation={conversation}
      brief={brief}
      meta={meta}
      campaign={campaign}
      handlerSummary={handlerSummary}
    />
  );

  return (
    <>
      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] lg:h-full lg:grid-cols-[290px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[290px_minmax(0,1fr)_300px]">
        {/* Panel 2: Conversation list */}
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col lg:border-r lg:border-border',
            mobileShowThread ? 'hidden lg:flex' : 'flex',
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
            <h1 className="text-base font-semibold tracking-tight">{t('title')}</h1>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {entries.length}
            </span>
          </div>

          <div className="flex shrink-0 flex-col gap-2 px-3 py-3">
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

            <fieldset className="scrollbar-none flex gap-1 overflow-x-auto border-0 p-0">
              <legend className="sr-only">{t('filterLabel')}</legend>
              {(['all', 'waiting_for_staff', 'ai_handling', 'staff_handling'] as const).map(
                (option) => {
                  const active = filter === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(option)}
                      className={cn(
                        'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                      )}
                    >
                      {t(`filters.${option}`)}
                    </button>
                  );
                },
              )}
            </fieldset>
          </div>

          <nav
            aria-label={t('listLabel')}
            className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-2 pb-3"
          >
            {filteredEntries.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                {t('noMatches')}
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {filteredEntries.map(({ conversation: item, lastMessage }) => {
                  const isSelected = item.id === conversation.id;
                  const itemName = nameOf(item);
                  const isVisitor = item.organisationId === null;
                  const timeLabel = lastMessage
                    ? format.dateTime(new Date(lastMessage.sentAt), {
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : null;
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/admin/inbox?conversation=${item.id}`}
                        scroll={false}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => setMobileShowThread(true)}
                        className={cn(
                          'flex items-start gap-2.5 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-accent/60',
                          isSelected && 'bg-accent text-accent-foreground',
                        )}
                      >
                        <Avatar size="sm" aria-hidden="true" className="mt-0.5 shrink-0">
                          <AvatarFallback>
                            {isVisitor ? <UserRound className="size-3.5" /> : initialsOf(itemName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={cn(
                                'truncate text-sm',
                                isSelected ? 'font-semibold text-foreground' : 'font-medium',
                              )}
                            >
                              {itemName}
                            </span>
                            {timeLabel ? (
                              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                {timeLabel}
                              </span>
                            ) : null}
                          </div>
                          {lastMessage ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {lastMessage.text}
                            </p>
                          ) : null}
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              aria-hidden="true"
                              className={cn(
                                'size-1.5 shrink-0 rounded-full',
                                STATE_DOT[item.state],
                              )}
                            />
                            <span className="truncate">
                              {labels(`conversationState.${item.state}`)}
                            </span>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </nav>
        </div>

        {/* Panel 3: Main conversation canvas */}
        <section
          aria-labelledby="open-conversation"
          className={cn(
            'flex h-[calc(100dvh-var(--demo-toolbar-h,0px)-3.5rem)] min-h-0 min-w-0 flex-col overflow-hidden lg:h-full',
            !mobileShowThread && 'hidden lg:flex',
          )}
        >
          {/* Single-row h-14 conversation header aligned with sidebar and inspector */}
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('backToList')}
                onClick={() => setMobileShowThread(false)}
                className="-ml-2 size-8 shrink-0 lg:hidden"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
              <Avatar size="sm" aria-hidden="true" className="shrink-0">
                <AvatarFallback>
                  {organisation ? initialsOf(clientName) : <UserRound className="size-3.5" />}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col">
                <h2
                  id="open-conversation"
                  className="truncate text-sm font-semibold leading-tight text-foreground"
                >
                  {clientName}
                </h2>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Globe aria-hidden="true" className="size-3 shrink-0" />
                  <span className="truncate">{t('channelWebsite')}</span>
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-2.5 py-1">
                <Switch
                  id={switchId}
                  checked={answering}
                  disabled={switching}
                  onCheckedChange={toggleTakeover}
                  aria-describedby={helpId}
                />
                <Label htmlFor={switchId} className="whitespace-nowrap text-xs font-medium">
                  {switchLabel}
                </Label>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('openDetails')}
                onClick={() => setDetailsOpen(true)}
                className="size-8 shrink-0 xl:hidden"
              >
                <PanelRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <p id={helpId} className="sr-only">
              {t('switchHelp')}
            </p>
          </div>

          {/* Scrollable grouped message log */}
          <div
            // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region requires keyboard focus
            tabIndex={0}
            className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6"
          >
            <ConversationLog
              messages={messages}
              label={t('logLabel', { name: clientName })}
              names={{ client: clientName, ai: t('alias'), staff: staffName }}
              typing={false}
              viewer="staff"
            />
          </div>

          {/* Pinned bottom composer dock */}
          <div className="shrink-0 border-t border-border/60 bg-background px-4 pt-3 pb-3 lg:px-6">
            <ChatComposer
              label={t('composerLabel', { name: clientName })}
              placeholder={t('composerPlaceholder')}
              onSend={send}
              disabledReason={disabledReason}
            />
          </div>
        </section>

        {/* Panel 4 (desktop xl+): Structured Client Details inspector */}
        <aside
          aria-label={t('sidePanel')}
          className="hidden min-h-0 flex-col border-l border-border xl:flex"
        >
          <div className="flex h-14 shrink-0 items-center border-b border-border px-5">
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {t('sidePanel')}
            </span>
          </div>
          <div className="scrollbar-subtle flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
            {detailsContent}
          </div>
        </aside>
      </div>

      {/* Tablet / Mobile Client Details Sheet drawer */}
      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <SheetContent side="right" className="w-80 overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t('sidePanel')}</SheetTitle>
            <SheetDescription>{clientName}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-5 px-4 pb-6">{detailsContent}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ClientDetailsContent({
  organisation,
  conversation,
  brief,
  meta,
  campaign,
  handlerSummary,
}: {
  organisation: ClientOrganisation | null;
  conversation: Conversation;
  brief: Brief | null;
  meta: MetaConnection | null;
  campaign: Campaign | null;
  handlerSummary: string;
}) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');

  return (
    <>
      {/* Section 1: Client information */}
      <div className="flex flex-col gap-3 text-sm">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t('clientTitle')}
        </h3>
        {organisation ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2.5">
              <Avatar size="sm" aria-hidden="true" className="mt-0.5 shrink-0">
                <AvatarFallback>{initialsOf(organisation.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{organisation.name}</p>
                <p className="text-xs text-muted-foreground">{organisation.industry}</p>
                <p className="text-xs text-muted-foreground">{organisation.city}</p>
              </div>
            </div>
            {meta ? (
              <Badge
                variant={meta.status === 'connected' ? 'success' : 'neutral'}
                className="w-fit"
              >
                {labels(`metaStatus.${meta.status}`)}
              </Badge>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t('visitorDescription')}</p>
        )}
      </div>

      <Separator />

      {/* Section 2: Conversation details */}
      <div className="flex flex-col gap-2.5 text-sm">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t('detailsTitle')}
        </h3>
        <dl className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t('detailsChannel')}</dt>
            <dd className="font-medium text-foreground">{t('channelWebsite')}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t('detailsHandler')}</dt>
            <dd className="font-medium text-foreground">{handlerSummary}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t('detailsStatus')}</dt>
            <dd>
              <Badge variant={STATE_BADGE[conversation.state]}>
                {labels(`conversationState.${conversation.state}`)}
              </Badge>
            </dd>
          </div>
        </dl>
      </div>

      <Separator />

      {/* Section 3: Current campaign brief */}
      <div className="flex flex-col items-start gap-2.5 text-sm">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t('briefTitle')}
        </h3>
        {brief ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-foreground">
                {t('briefVersion', { version: brief.version })}
              </span>
              <ApprovalStatusBadge status={brief.status} />
            </div>
            <p className="line-clamp-3 text-xs text-muted-foreground">{brief.offer}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              <Money amount={brief.budget} className="font-medium text-foreground" /> ·{' '}
              {t('briefDuration', { days: brief.durationDays })}
            </p>
            <Link
              href={`/admin/briefs/${brief.id}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <FileText aria-hidden="true" className="size-3.5" />
              {t('openBrief', { version: brief.version })}
            </Link>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">{t('noBrief')}</p>
        )}
      </div>

      {/* Section 4: Quick actions (real routes only) */}
      {organisation ? (
        <>
          <Separator />
          <div className="flex flex-col gap-2 text-sm">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t('quickActionsTitle')}
            </h3>
            <div className="flex flex-col gap-1.5">
              <Link
                href={`/admin/campaign?client=${organisation.id}`}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'justify-start')}
              >
                <Megaphone aria-hidden="true" className="size-3.5" />
                {t('openCampaignWorkspace')}
              </Link>
              <Link
                href={`/admin/clients/${organisation.id}`}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'justify-start')}
              >
                <Building2 aria-hidden="true" className="size-3.5" />
                {t('openClient')}
              </Link>
              {campaign ? (
                <Link
                  href={`/admin/campaigns/${campaign.id}`}
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'justify-start',
                  )}
                >
                  <Megaphone aria-hidden="true" className="size-3.5" />
                  {t('openLiveCampaign')}
                </Link>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
