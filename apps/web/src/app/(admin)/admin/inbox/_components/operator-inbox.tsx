'use client';

import type {
  Brief,
  Campaign,
  ClientOrganisation,
  Conversation,
  ConversationChannel,
  Message,
  MetaConnection,
} from '@alias/contracts';
import {
  ArrowLeft,
  Building2,
  FileText,
  Megaphone,
  MessagesSquare,
  PanelRight,
  Search,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getBrief } from '@/lib/data/briefs';
import { getCampaignForRun } from '@/lib/data/campaigns';
import {
  type ClientFactUpdateInput,
  getClientFacts,
  updateClientFact,
} from '@/lib/data/client-facts';
import {
  getConversationStaff,
  getMessages,
  handBackConversation,
  type InboxConversationItem,
  listInboxConversations,
  markConversationRead,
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
import { CampaignBriefPanel } from './campaign-brief-panel';
import { ChannelIcon } from './channel-icon';
import { SuggestionsPanel } from './suggestions-panel';

type ChannelFilter = 'all' | ConversationChannel;

const CHANNELS: readonly ChannelFilter[] = ['all', 'website', 'whatsapp', 'messenger', 'instagram'];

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

const CHANNEL_TEXT: Record<ConversationChannel, string> = {
  website: 'text-channel-website',
  whatsapp: 'text-channel-whatsapp',
  messenger: 'text-channel-messenger',
  instagram: 'text-channel-instagram',
};

const CHANNEL_RING: Record<ConversationChannel, string> = {
  website: 'ring-1 ring-channel-website',
  whatsapp: 'ring-1 ring-channel-whatsapp',
  messenger: 'ring-1 ring-channel-messenger',
  instagram: 'ring-1 ring-channel-instagram',
};

const CHANNEL_UNDERLINE_FAINT: Record<ConversationChannel, string> = {
  website: 'bg-channel-website/35',
  whatsapp: 'bg-channel-whatsapp/35',
  messenger: 'bg-channel-messenger/35',
  instagram: 'bg-channel-instagram/35',
};

const CHANNEL_UNDERLINE_ACTIVE: Record<ConversationChannel, string> = {
  website: 'bg-channel-website',
  whatsapp: 'bg-channel-whatsapp',
  messenger: 'bg-channel-messenger',
  instagram: 'bg-channel-instagram',
};

type ConversationListEntry = InboxConversationItem & {
  lastMessage: Message | null;
};

/** Reads newest-first conversations with unread state, last messages, and explicit selection. */
async function readInbox(selectedId: string | null) {
  const [session, items, clients] = await Promise.all([
    getSession(),
    listInboxConversations(),
    listClientsFor(),
  ]);
  const allMessages = await Promise.all(items.map((item) => getMessages(item.conversation.id)));
  const entries: ConversationListEntry[] = items.map((item, index) => {
    const thread = allMessages[index] ?? [];
    const lastNonSystem =
      thread.filter((m) => m.author !== 'system').at(-1) ?? thread.at(-1) ?? null;
    return { ...item, lastMessage: lastNonSystem };
  });

  const selectedIndex =
    selectedId !== null ? entries.findIndex((entry) => entry.conversation.id === selectedId) : -1;
  const selectedEntry = selectedIndex >= 0 ? (entries[selectedIndex] ?? null) : null;
  if (!selectedEntry) {
    return { meId: session.persona?.id ?? null, entries, clients, open: null };
  }

  const selected = selectedEntry.conversation;
  const organisation = clients.find((client) => client.id === selected.organisationId) ?? null;
  const run = organisation ? await getCurrentRun(organisation.id) : null;
  const [staff, brief, meta, campaign, clientFacts] = await Promise.all([
    getConversationStaff(selected.id),
    run ? getBrief(run.id) : null,
    organisation ? getMetaConnection(organisation.id) : null,
    run ? getCampaignForRun(run.id) : null,
    organisation ? getClientFacts(organisation.id) : null,
  ]);
  const messages = allMessages[selectedIndex] ?? [];

  return {
    meId: session.persona?.id ?? null,
    entries,
    clients,
    open: {
      conversation: selected,
      unread: selectedEntry.unread,
      organisation,
      messages,
      staff,
      brief,
      meta,
      campaign,
      clientFacts,
    },
  };
}

/**
 * Full-page Messenger-style Operator Inbox combining the three-panel workspace, **Return to
 * dashboard**, **Unread** toggle beside **Inbox**, channel tabs (`All`, `Website`, `WhatsApp`,
 * `Messenger`, `Instagram`), search, newest-first list, no auto-selection, and per-staff read
 * tracking.
 */
export function OperatorInbox({ selectedId }: { selectedId: string | null }) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const switchId = useId();
  const helpId = useId();
  const searchId = useId();

  const [switching, setSwitching] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [search, setSearch] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'details' | 'brief' | 'suggestions'>('details');
  const [draftState, setDraftState] = useState<{ conversationId: string | null; text: string }>({
    conversationId: selectedId,
    text: '',
  });
  const composerFieldRef = useRef<HTMLTextAreaElement>(null);
  const focusComposerOnCloseRef = useRef(false);

  const replyDraft = draftState.conversationId === selectedId ? draftState.text : '';
  function updateReplyDraft(next: string | ((current: string) => string)) {
    setDraftState((prev) => {
      const current = prev.conversationId === selectedId ? prev.text : '';
      return {
        conversationId: selectedId,
        text: typeof next === 'function' ? next(current) : next,
      };
    });
  }

  const inbox = useDemoQuery(() => readInbox(selectedId), [selectedId]);

  const openId = inbox.status === 'success' ? (inbox.data.open?.conversation.id ?? null) : null;
  const openIsUnread = inbox.status === 'success' ? (inbox.data.open?.unread ?? false) : false;

  useEffect(() => {
    if (openId && openIsUnread) {
      void markConversationRead({ conversationId: openId });
    }
  }, [openId, openIsUnread]);

  const entries: ConversationListEntry[] = inbox.status === 'success' ? inbox.data.entries : [];
  const unreadCount = entries.filter((entry) => entry.unread).length;

  const headerBar = (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('title')}</h1>
        {inbox.status === 'success' && entries.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly((current) => !current)}
            className={cn(unreadOnly && 'border-foreground bg-accent text-accent-foreground')}
          >
            <span>{t('unreadToggle')}</span>
            <Badge variant="neutral">{unreadCount}</Badge>
          </Button>
        ) : null}
      </div>
      <Link href="/admin" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
        <ArrowLeft aria-hidden="true" />
        <span>{t('returnToDashboard')}</span>
      </Link>
    </div>
  );

  if (inbox.status === 'loading') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar}
        <div className="px-4 py-6 sm:px-6">
          <LoadingState />
        </div>
      </div>
    );
  }
  if (inbox.status === 'error') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar}
        <div className="px-4 py-6 sm:px-6">
          <ErrorState message={t('loadError')} onRetry={inbox.retry} />
        </div>
      </div>
    );
  }

  const { meId, clients, open } = inbox.data;
  if (entries.length === 0) {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar}
        <div className="px-4 py-6 sm:px-6">
          <EmptyState
            icon={MessagesSquare}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
          />
        </div>
      </div>
    );
  }

  const nameOf = (conversation: Conversation) =>
    clients.find((client) => client.id === conversation.organisationId)?.name ??
    labels('newVisitor');

  const queryText = search.trim().toLowerCase();
  const channelCounts: Record<ChannelFilter, number> = {
    all: entries.length,
    website: entries.filter((entry) => entry.conversation.channel === 'website').length,
    whatsapp: entries.filter((entry) => entry.conversation.channel === 'whatsapp').length,
    messenger: entries.filter((entry) => entry.conversation.channel === 'messenger').length,
    instagram: entries.filter((entry) => entry.conversation.channel === 'instagram').length,
  };

  const filteredEntries = entries.filter((entry) => {
    if (unreadOnly && !entry.unread) return false;
    if (channelFilter !== 'all' && entry.conversation.channel !== channelFilter) return false;
    if (queryText.length > 0 && !nameOf(entry.conversation).toLowerCase().includes(queryText)) {
      return false;
    }
    return true;
  });

  function emptyFilterCopy() {
    if (queryText.length > 0) {
      return {
        title: t('emptyFiltered.searchTitle'),
        description: t('emptyFiltered.searchDescription'),
      };
    }
    if (unreadOnly && channelFilter === 'all') {
      return {
        title: t('emptyFiltered.unreadTitle'),
        description: t('emptyFiltered.unreadDescription'),
      };
    }
    if (unreadOnly && channelFilter !== 'all') {
      return {
        title: t('emptyFiltered.unreadChannelTitle', {
          channel: labels(`channel.${channelFilter}`),
        }),
        description: t('emptyFiltered.unreadChannelDescription'),
      };
    }
    if (channelFilter !== 'all') {
      return {
        title: t('emptyFiltered.channelTitle', { channel: labels(`channel.${channelFilter}`) }),
        description: t('emptyFiltered.channelDescription'),
      };
    }
    return { title: t('emptyTitle'), description: t('emptyDescription') };
  }

  const renderOpenPane = () => {
    if (!open) {
      return (
        <div className="hidden min-h-0 items-center justify-center p-6 lg:flex xl:col-span-2">
          <EmptyState
            icon={MessagesSquare}
            title={t('noSelectionTitle')}
            description={t('noSelectionDescription')}
          />
        </div>
      );
    }

    const { conversation, organisation, messages, staff, brief, meta, campaign, clientFacts } =
      open;
    const clientName = nameOf(conversation);
    const staffName = (id: string | null) =>
      id === meId
        ? t('you')
        : (staff.find((member) => member.id === id)?.name ?? t('staffFallback'));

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

    let askDisabledLabel: string | null = null;
    if (!answering) {
      askDisabledLabel = t('brief.takeOverToAsk');
    } else if (!answeringIsMe) {
      askDisabledLabel = t('brief.otherStaffAnswering', {
        name: staffName(conversation.assignedStaffId),
      });
    }

    function loadIntoComposer(text: string, toastMessage: string) {
      updateReplyDraft((current) => (current.trim().length > 0 ? `${current}\n\n${text}` : text));
      toast.success(toastMessage);
      if (detailsOpen) {
        focusComposerOnCloseRef.current = true;
        setDetailsOpen(false);
      } else {
        requestAnimationFrame(() => composerFieldRef.current?.focus());
      }
    }

    function handleAskClient(fieldLabel: string, question: string) {
      loadIntoComposer(question, t('brief.questionLoaded', { field: fieldLabel }));
    }

    function handleUseSuggestion(text: string) {
      loadIntoComposer(text, t('suggestions.draftLoaded'));
    }

    async function handleUpdateFact(input: ClientFactUpdateInput) {
      await updateClientFact(input);
    }

    const campaignBriefContent = (
      <CampaignBriefPanel
        key={clientFacts?.organisationId ?? 'visitor'}
        clientFacts={clientFacts}
        canAsk={answeringIsMe}
        askDisabledLabel={askDisabledLabel}
        askDisabledReason={disabledReason ?? null}
        onAskClient={handleAskClient}
        onUpdateFact={handleUpdateFact}
      />
    );

    let suggestionsDisabledNote: string | null = null;
    if (!answering) {
      suggestionsDisabledNote = t('suggestions.takeOverToReply');
    } else if (!answeringIsMe) {
      suggestionsDisabledNote = t('suggestions.otherStaffAnswering', {
        name: staffName(conversation.assignedStaffId),
      });
    }

    const suggestionsContent = (
      <SuggestionsPanel
        conversationState={conversation.state}
        messages={messages}
        brandName={organisation?.name ?? null}
        canReply={answeringIsMe}
        replyDisabledNote={suggestionsDisabledNote}
        onUseSuggestion={handleUseSuggestion}
      />
    );

    return (
      <>
        {/* Panel 2: Main conversation canvas */}
        <section
          aria-labelledby="open-conversation"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:h-full"
        >
          {/* Single-row h-14 conversation header aligned with sidebar and inspector */}
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/admin/inbox"
                aria-label={t('backToList')}
                className={cn(
                  buttonVariants({ variant: 'ghost', size: 'icon' }),
                  '-ml-2 size-8 shrink-0 lg:hidden',
                )}
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Link>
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
                <span
                  className={cn(
                    'flex items-center gap-1 text-xs',
                    CHANNEL_TEXT[conversation.channel],
                  )}
                >
                  <ChannelIcon channel={conversation.channel} className="size-3 shrink-0" />
                  <span className="truncate">{labels(`channel.${conversation.channel}`)}</span>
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
              fieldRef={composerFieldRef}
              value={replyDraft}
              onValueChange={updateReplyDraft}
              label={t('composerLabel', { name: clientName })}
              placeholder={t('composerPlaceholder')}
              onSend={send}
              disabledReason={disabledReason}
            />
          </div>
        </section>

        {/* Panel 3 (desktop xl+): Tabbed Details and Campaign brief inspector */}
        <aside
          aria-label={t('sidePanel')}
          className="hidden min-h-0 flex-col border-l border-border xl:flex"
        >
          <Tabs
            value={rightTab}
            onValueChange={(value) => setRightTab(value as 'details' | 'brief' | 'suggestions')}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <div className="flex h-14 shrink-0 items-center border-b border-border px-4">
              <TabsList aria-label={t('rightTabsLabel')} className="w-full">
                <TabsTrigger value="details" className="px-2 text-xs">
                  {t('rightTabs.details')}
                </TabsTrigger>
                <TabsTrigger value="brief" className="px-2 text-xs">
                  {t('rightTabs.brief')}
                </TabsTrigger>
                <TabsTrigger value="suggestions" className="px-2 text-xs">
                  {t('rightTabs.suggestions')}
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent
              value="details"
              className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto p-5"
            >
              <div className="flex flex-col gap-5">{detailsContent}</div>
            </TabsContent>
            <TabsContent
              value="brief"
              className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto p-4"
            >
              {campaignBriefContent}
            </TabsContent>
            <TabsContent
              value="suggestions"
              className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto p-4"
            >
              {suggestionsContent}
            </TabsContent>
          </Tabs>
        </aside>

        {/* Tablet / Mobile Client Details Sheet drawer */}
        <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
          <SheetContent
            side="right"
            onCloseAutoFocus={(event) => {
              if (focusComposerOnCloseRef.current) {
                focusComposerOnCloseRef.current = false;
                event.preventDefault();
                composerFieldRef.current?.focus();
              }
            }}
            className="w-80 overflow-y-auto"
          >
            <SheetHeader>
              <SheetTitle>{t('sidePanel')}</SheetTitle>
              <SheetDescription>{clientName}</SheetDescription>
            </SheetHeader>
            <Tabs
              value={rightTab}
              onValueChange={(value) => setRightTab(value as 'details' | 'brief' | 'suggestions')}
              className="flex flex-col gap-4 px-4 pb-6"
            >
              <TabsList aria-label={t('rightTabsLabel')} className="w-full">
                <TabsTrigger value="details" className="px-2 text-xs">
                  {t('rightTabs.details')}
                </TabsTrigger>
                <TabsTrigger value="brief" className="px-2 text-xs">
                  {t('rightTabs.brief')}
                </TabsTrigger>
                <TabsTrigger value="suggestions" className="px-2 text-xs">
                  {t('rightTabs.suggestions')}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="details" className="flex flex-col gap-5">
                {detailsContent}
              </TabsContent>
              <TabsContent value="brief">{campaignBriefContent}</TabsContent>
              <TabsContent value="suggestions">{suggestionsContent}</TabsContent>
            </Tabs>
          </SheetContent>
        </Sheet>
      </>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
      {headerBar}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[420px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[420px_minmax(0,1fr)_360px]">
        {/* Panel 1: Conversation list (Search -> Channel tabs -> List) */}
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col lg:border-r lg:border-border',
            open ? 'hidden lg:flex' : 'flex',
          )}
        >
          <div className="shrink-0 px-3 pt-3 pb-2">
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

          <Tabs
            value={channelFilter}
            onValueChange={(value) => setChannelFilter(value as ChannelFilter)}
            className="shrink-0 gap-0 border-b border-border px-3 pb-2.5"
          >
            <TabsList
              aria-label={t('channelTabsLabel')}
              className="scrollbar-none w-full max-w-full justify-start gap-0.5 overflow-x-auto"
            >
              {CHANNELS.map((channel) => {
                const isSelected = channelFilter === channel;
                return (
                  <TabsTrigger
                    key={channel}
                    value={channel}
                    className="relative flex-none shrink-0 gap-1 whitespace-nowrap px-2 pb-1 text-xs"
                  >
                    <ChannelIcon
                      channel={channel}
                      className={cn(
                        'size-3.5 shrink-0',
                        channel !== 'all' && CHANNEL_TEXT[channel],
                      )}
                    />
                    <span className={cn(!isSelected && 'sr-only')}>
                      {labels(`channel.${channel}`)}
                    </span>
                    <Badge variant="neutral">{channelCounts[channel]}</Badge>
                    {channel !== 'all' ? (
                      <span
                        aria-hidden="true"
                        data-slot="channel-underline"
                        className={cn(
                          'pointer-events-none absolute inset-x-2 bottom-0.5 h-0.5 rounded-full transition-colors',
                          isSelected
                            ? CHANNEL_UNDERLINE_ACTIVE[channel]
                            : CHANNEL_UNDERLINE_FAINT[channel],
                        )}
                      />
                    ) : null}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            {CHANNELS.map((channel) => (
              <TabsContent key={channel} value={channel} forceMount className="hidden" />
            ))}
          </Tabs>

          <nav
            aria-label={t('listLabel')}
            className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-2 py-2"
          >
            {filteredEntries.length === 0 ? (
              <div className="px-1 py-4">
                <EmptyState icon={MessagesSquare} {...emptyFilterCopy()} />
              </div>
            ) : (
              <ul className="flex flex-col gap-1">
                {filteredEntries.map((entry) => {
                  const item = entry.conversation;
                  const isSelected = open?.conversation.id === item.id;
                  const itemName = nameOf(item);
                  const isVisitor = item.organisationId === null;
                  const timeLabel = entry.lastMessage
                    ? format.dateTime(new Date(entry.lastMessage.sentAt), {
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
                        className={cn(
                          'flex items-start gap-2.5 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-accent/60',
                          isSelected && 'bg-accent text-accent-foreground',
                        )}
                      >
                        <Avatar
                          size="sm"
                          aria-hidden="true"
                          className={cn('mt-0.5 shrink-0', CHANNEL_RING[item.channel])}
                        >
                          <AvatarFallback>
                            {isVisitor ? <UserRound className="size-3.5" /> : initialsOf(itemName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'truncate text-sm',
                                entry.unread ? 'font-semibold text-foreground' : 'font-medium',
                              )}
                            >
                              {itemName}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {entry.unread ? (
                                <span className="inline-flex size-2 shrink-0 rounded-full bg-info">
                                  <span className="sr-only">{t('unreadLabel')}</span>
                                </span>
                              ) : null}
                              {timeLabel ? (
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  {timeLabel}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          {entry.lastMessage ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {entry.lastMessage.text}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                CHANNEL_TEXT[item.channel],
                              )}
                            >
                              <ChannelIcon channel={item.channel} className="size-3 shrink-0" />
                              <span>{labels(`channel.${item.channel}`)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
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

        {renderOpenPane()}
      </div>
    </div>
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
            <dd className="font-medium text-foreground">
              {labels(`channel.${conversation.channel}`)}
            </dd>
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
