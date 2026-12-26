'use client';

import type {
  CampaignDto,
  ClientFacts,
  ConversationChannel,
  ConversationDto,
  ConversationState,
  InboxConversationSummaryDto,
  Message,
  Organisation,
} from '@alias/contracts';
import {
  ArrowLeft,
  Building2,
  Megaphone,
  MessagesSquare,
  PanelRight,
  Search,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { useChatRefresh } from '@/app/_components/use-chat-refresh';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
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
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import { fetchClientFacts, patchClientFacts } from '@/lib/admin-facts-api';
import {
  AdminInboxApiError,
  deriveAdminInboxDisplayState,
  fetchAdminConversationDetail,
  fetchInboxConversations,
  handBackAdminConversation,
  mapAdminMessageDtoToLogMessage,
  markAdminConversationRead,
  resolveStaffDisplayName,
  sendAdminStaffMessage,
  sortInboxSummariesNewestFirst,
  takeOverAdminConversation,
} from '@/lib/admin-inbox-api';
import {
  isNewerConversation,
  mergeInboxSummaries,
  mergeMessages,
  newestConversation,
} from '@/lib/chat-refresh';
import { type ClientFactUpdateInput, clientFactPatchFromInput } from '@/lib/client-facts-helpers';
import { initialsOf } from '@/lib/initials';
import { fetchOrganisationCampaigns, fetchOrganisations } from '@/lib/organisations-api';
import { cn } from '@/lib/utils';
import { CampaignBriefPanel } from './campaign-brief-panel';
import { ChannelIcon } from './channel-icon';
import { SuggestionsPanel } from './suggestions-panel';

type ChannelFilter = 'all' | ConversationChannel;

const CHANNELS: readonly ChannelFilter[] = ['all', 'website', 'whatsapp', 'messenger', 'instagram'];

const STATE_BADGE: Record<ConversationState, 'warning' | 'info' | 'neutral'> = {
  waiting_for_staff: 'warning',
  staff_handling: 'info',
  ai_handling: 'neutral',
};

const STATE_DOT: Record<ConversationState, string> = {
  waiting_for_staff: 'bg-warning',
  staff_handling: 'bg-info',
  ai_handling: 'bg-muted-foreground/60',
};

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

type InboxListState =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      entries: InboxConversationSummaryDto[];
      organisationsById: Map<string, Organisation>;
    };

type ClientFactsState =
  | { status: 'loading'; data: null }
  | { status: 'error'; data: null }
  | { status: 'ready'; data: ClientFacts };

type OpenConversationState =
  | { status: 'idle' }
  | { status: 'loading'; conversationId: string }
  | { status: 'error'; conversationId: string }
  | {
      status: 'ready';
      conversation: ConversationDto;
      /**
       * `updatedAt` of the conversation when all its messages were last loaded. Replying only adds
       * that one message, so it must not move this: a client message may still be missing.
       */
      loadedVersion: string;
      organisation: Organisation | null;
      messages: Message[];
      campaigns: CampaignDto[];
    };

/**
 * Full-page Messenger-style Operator Inbox (`/admin/inbox`) backed by the real Conversations,
 * Organisations, Campaigns, and Client Facts APIs.
 */
export function OperatorInbox({ selectedId }: { selectedId: string | null }) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const session = useSession();
  const switchId = useId();
  const helpId = useId();
  const searchId = useId();

  const meId = session.status === 'authenticated' ? session.access.user.userId : null;

  const [listState, setListState] = useState<InboxListState>({ status: 'loading' });
  const [listAttempt, setListAttempt] = useState(0);
  const [openState, setOpenState] = useState<OpenConversationState>({ status: 'idle' });
  const [openAttempt, setOpenAttempt] = useState(0);
  const [factsState, setFactsState] = useState<ClientFactsState>({ status: 'loading', data: null });
  const [factsAttempt, setFactsAttempt] = useState(0);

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
  const switchingRef = useRef(false);
  const markedReadKeyRef = useRef<string | null>(null);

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

  const retryList = useCallback(() => {
    setListAttempt((count) => count + 1);
  }, []);

  const retryOpen = useCallback(() => {
    setOpenAttempt((count) => count + 1);
  }, []);

  const retryFacts = useCallback(() => {
    setFactsAttempt((count) => count + 1);
  }, []);

  // Load conversation list and client organisation directory from real APIs.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `listAttempt` triggers explicit retries.
  useEffect(() => {
    if (session.status !== 'authenticated') {
      return;
    }

    let cancelled = false;
    setListState((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }));

    Promise.all([fetchInboxConversations(), fetchOrganisations()])
      .then(([entries, organisations]) => {
        if (cancelled) return;
        const organisationsById = new Map(organisations.map((org) => [org.id, org]));
        setListState({ status: 'ready', entries, organisationsById });
      })
      .catch(() => {
        if (cancelled) return;
        setListState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [session.status, listAttempt]);

  const selectedSummary =
    listState.status === 'ready' && selectedId !== null
      ? (listState.entries.find((entry) => entry.conversation.id === selectedId) ?? null)
      : null;

  const selectedSummaryConvId = selectedSummary?.conversation.id ?? null;
  const selectedSummaryOrgId = selectedSummary?.conversation.organisationId ?? null;
  const selectedSummaryUnread = selectedSummary?.unread ?? false;
  const selectedSummaryLastMessageAt = selectedSummary?.conversation.lastMessageAt ?? '';

  // Load conversation messages and campaigns whenever selection changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `openAttempt` triggers explicit retries.
  useEffect(() => {
    if (listState.status !== 'ready') {
      setOpenState({ status: 'idle' });
      return;
    }
    if (!selectedId || !selectedSummaryConvId || !selectedSummaryOrgId) {
      setOpenState({ status: 'idle' });
      return;
    }

    let cancelled = false;
    const organisation = listState.organisationsById.get(selectedSummaryOrgId) ?? null;
    setOpenState({ status: 'loading', conversationId: selectedSummaryConvId });

    Promise.all([
      fetchAdminConversationDetail(selectedSummaryOrgId, selectedSummaryConvId),
      fetchOrganisationCampaigns(selectedSummaryOrgId).catch(() => [] as CampaignDto[]),
    ])
      .then(([detail, campaigns]) => {
        if (cancelled) return;
        setOpenState({
          status: 'ready',
          conversation: detail.conversation,
          loadedVersion: detail.conversation.updatedAt,
          organisation,
          messages: detail.messages.map(mapAdminMessageDtoToLogMessage),
          campaigns,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setOpenState({ status: 'error', conversationId: selectedSummaryConvId });
      });

    return () => {
      cancelled = true;
    };
  }, [listState.status, selectedId, selectedSummaryConvId, selectedSummaryOrgId, openAttempt]);

  // Load ClientFacts independently so transient facts failures show an inline retry inside the tab.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `factsAttempt` triggers explicit retries.
  useEffect(() => {
    if (listState.status !== 'ready' || !selectedSummaryOrgId) {
      setFactsState({ status: 'loading', data: null });
      return;
    }

    let cancelled = false;
    setFactsState({ status: 'loading', data: null });

    fetchClientFacts(selectedSummaryOrgId)
      .then((response) => {
        if (cancelled) return;
        setFactsState({ status: 'ready', data: response.clientFacts });
      })
      .catch(() => {
        if (cancelled) return;
        setFactsState({ status: 'error', data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [listState.status, selectedSummaryOrgId, factsAttempt]);

  // Record per-staff read timestamp only when opening an unread conversation.
  useEffect(() => {
    if (!selectedSummaryConvId || !selectedSummaryOrgId || !selectedSummaryUnread) {
      return;
    }
    const key = `${selectedSummaryConvId}:${selectedSummaryLastMessageAt}`;
    if (markedReadKeyRef.current === key) {
      return;
    }
    markedReadKeyRef.current = key;

    let cancelled = false;
    markAdminConversationRead(selectedSummaryOrgId, selectedSummaryConvId)
      .then(() => {
        if (cancelled) return;
        setListState((prev) => {
          if (prev.status !== 'ready') return prev;
          return {
            ...prev,
            entries: prev.entries.map((entry) =>
              entry.conversation.id === selectedSummaryConvId ? { ...entry, unread: false } : entry,
            ),
          };
        });
      })
      .catch(() => {
        if (markedReadKeyRef.current === key) {
          markedReadKeyRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedSummaryConvId,
    selectedSummaryOrgId,
    selectedSummaryUnread,
    selectedSummaryLastMessageAt,
  ]);

  // Show new messages, handovers and conversations without a reload.
  const refreshInbox = useCallback(async () => {
    if (listState.status !== 'ready') return;
    const incoming = await fetchInboxConversations();

    // A conversation of a new client needs the client's name too.
    let { organisationsById } = listState;
    if (incoming.some((entry) => !organisationsById.has(entry.conversation.organisationId))) {
      const organisations = await fetchOrganisations();
      organisationsById = new Map(organisations.map((org) => [org.id, org]));
    }
    setListState((prev) =>
      prev.status === 'ready'
        ? {
            status: 'ready',
            entries: sortInboxSummariesNewestFirst(mergeInboxSummaries(prev.entries, incoming)),
            organisationsById,
          }
        : prev,
    );

    if (openState.status !== 'ready') return;
    const shown = openState.conversation;
    const latest = incoming.find((entry) => entry.conversation.id === shown.id)?.conversation;
    if (!latest || !isNewerConversation(latest, { updatedAt: openState.loadedVersion })) return;

    const detail = await fetchAdminConversationDetail(shown.organisationId, shown.id);
    setOpenState((prev) => {
      if (prev.status !== 'ready' || prev.conversation.id !== detail.conversation.id) return prev;
      return {
        ...prev,
        conversation: newestConversation(prev.conversation, detail.conversation),
        loadedVersion: detail.conversation.updatedAt,
        messages: mergeMessages(prev.messages, detail.messages.map(mapAdminMessageDtoToLogMessage)),
      };
    });
  }, [listState, openState]);
  useChatRefresh(refreshInbox, listState.status === 'ready');

  const entries = listState.status === 'ready' ? listState.entries : [];
  const unreadCount = entries.filter((entry) => entry.unread).length;

  const headerBar = (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('title')}</h1>
        {listState.status === 'ready' && entries.length > 0 ? (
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

  if (session.status === 'loading' || listState.status === 'loading') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar}
        <div className="px-4 py-6 sm:px-6">
          <LoadingState />
        </div>
      </div>
    );
  }
  if (listState.status === 'error') {
    return (
      <div className="flex flex-1 flex-col">
        {headerBar}
        <div className="px-4 py-6 sm:px-6">
          <ErrorState message={t('loadError')} onRetry={retryList} />
        </div>
      </div>
    );
  }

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

  const { organisationsById } = listState;
  const nameOf = (conversation: ConversationDto) =>
    organisationsById.get(conversation.organisationId)?.name ?? labels('newVisitor');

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

  const updateListEntryAfterMutation = (
    updatedConversation: ConversationDto,
    latestMessageDto?: InboxConversationSummaryDto['latestMessage'],
    markRead = false,
  ) => {
    setListState((prev) => {
      if (prev.status !== 'ready') return prev;
      const updatedEntries = prev.entries.map((entry) => {
        if (entry.conversation.id !== updatedConversation.id) return entry;
        return {
          ...entry,
          conversation: updatedConversation,
          latestMessage: latestMessageDto !== undefined ? latestMessageDto : entry.latestMessage,
          unread: markRead ? false : entry.unread,
        };
      });
      return {
        ...prev,
        entries: sortInboxSummariesNewestFirst(updatedEntries),
      };
    });
  };

  const renderOpenPane = () => {
    if (openState.status === 'idle') {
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

    if (openState.status === 'loading') {
      return (
        <div className="flex min-h-0 items-center justify-center p-6 lg:flex xl:col-span-2">
          <LoadingState />
        </div>
      );
    }

    if (openState.status === 'error') {
      return (
        <div className="flex min-h-0 items-center justify-center p-6 lg:flex xl:col-span-2">
          <ErrorState message={t('loadError')} onRetry={retryOpen} />
        </div>
      );
    }

    const { conversation, organisation, messages, campaigns } = openState;
    const displayState = deriveAdminInboxDisplayState(conversation);
    const clientName = nameOf(conversation);
    const staffName = (id: string | null) =>
      resolveStaffDisplayName(id, {
        meId,
        handlerUserId: conversation.handlerUserId,
        messages,
        youLabel: t('you'),
        fallbackLabel: t('staffFallback'),
      });

    const answering = conversation.state === 'staff_handling';
    const answeringIsMe = answering && meId !== null && conversation.handlerUserId === meId;
    let switchLabel: string;
    if (answeringIsMe) switchLabel = t('switch.you');
    else if (answering) {
      switchLabel = t('switch.other', { name: staffName(conversation.handlerUserId) });
    } else if (displayState === 'waiting_for_staff') {
      switchLabel = t('switch.waiting');
    } else {
      switchLabel = t('switch.ai');
    }

    let disabledReason: string | undefined;
    if (!answering) disabledReason = t('composerDisabled');
    else if (!answeringIsMe) {
      disabledReason = t('composerDisabledOther', {
        name: staffName(conversation.handlerUserId),
      });
    }

    async function toggleTakeover(takeOver: boolean) {
      if (switchingRef.current) return;
      switchingRef.current = true;
      setSwitching(true);
      try {
        const result = takeOver
          ? await takeOverAdminConversation(conversation.organisationId, conversation.id)
          : await handBackAdminConversation(conversation.organisationId, conversation.id);
        const systemMsg = mapAdminMessageDtoToLogMessage(result.systemMessage);

        setOpenState((prev) => {
          if (prev.status !== 'ready' || prev.conversation.id !== result.conversation.id) {
            return prev;
          }
          return {
            ...prev,
            conversation: newestConversation(prev.conversation, result.conversation),
            messages: mergeMessages(prev.messages, [systemMsg]),
          };
        });
        updateListEntryAfterMutation(result.conversation, result.systemMessage);
        toast.success(takeOver ? t('takeOverDone') : t('handBackDone'));
      } catch (error) {
        toast.error(t('switchError'));
        if (error instanceof AdminInboxApiError && error.status === 409) {
          retryOpen();
          retryList();
        }
      } finally {
        switchingRef.current = false;
        setSwitching(false);
      }
    }

    async function send(text: string) {
      if (!meId) {
        toast.error(t('sendError'));
        throw new Error('Staff session required to send messages');
      }
      try {
        const result = await sendAdminStaffMessage(conversation.organisationId, conversation.id, {
          text,
          staffUserId: meId,
        });
        const sentMsg = mapAdminMessageDtoToLogMessage(result.message);
        setOpenState((prev) => {
          if (prev.status !== 'ready' || prev.conversation.id !== result.conversation.id) {
            return prev;
          }
          return {
            ...prev,
            conversation: newestConversation(prev.conversation, result.conversation),
            messages: mergeMessages(prev.messages, [sentMsg]),
          };
        });
        updateListEntryAfterMutation(result.conversation, result.message, true);
      } catch (error) {
        toast.error(t('sendError'));
        throw error;
      }
    }

    const handlerSummary =
      conversation.state === 'staff_handling'
        ? staffName(conversation.handlerUserId)
        : conversation.state === 'ai_handling'
          ? t('alias')
          : labels('unassigned');

    const detailsContent = (
      <ClientDetailsContent
        organisation={organisation}
        conversation={conversation}
        displayState={displayState}
        clientFacts={factsState.data}
        campaigns={campaigns}
        handlerSummary={handlerSummary}
      />
    );

    let askDisabledLabel: string | null = null;
    if (!answering) {
      askDisabledLabel = t('brief.takeOverToAsk');
    } else if (!answeringIsMe) {
      askDisabledLabel = t('brief.otherStaffAnswering', {
        name: staffName(conversation.handlerUserId),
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
      const response = await patchClientFacts(
        input.organisationId,
        clientFactPatchFromInput(input),
      );
      setFactsState({ status: 'ready', data: response.clientFacts });
    }

    const campaignBriefContent =
      factsState.status === 'loading' ? (
        <LoadingState />
      ) : factsState.status === 'error' ? (
        <ErrorState message={t('brief.loadError')} onRetry={retryFacts} />
      ) : (
        <CampaignBriefPanel
          key={factsState.data.organisationId}
          clientFacts={factsState.data}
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
        name: staffName(conversation.handlerUserId),
      });
    }

    const suggestionsContent = (
      <SuggestionsPanel
        conversationState={displayState}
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

        {/* Panel 3 (desktop xl+): Tabbed Details, Campaign brief, and Suggestions inspector */}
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
            selectedId && selectedSummary ? 'hidden lg:flex' : 'flex',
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
                  const itemState = deriveAdminInboxDisplayState(item);
                  const isSelected = selectedId === item.id;
                  const itemName = nameOf(item);
                  const timeLabel = entry.latestMessage
                    ? format.dateTime(new Date(entry.latestMessage.sentAt), {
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
                          <AvatarFallback>{initialsOf(itemName)}</AvatarFallback>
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
                          {entry.latestMessage ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {entry.latestMessage.text}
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
                                  STATE_DOT[itemState],
                                )}
                              />
                              <span className="truncate">
                                {labels(`conversationState.${itemState}`)}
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
  displayState,
  clientFacts,
  campaigns,
  handlerSummary,
}: {
  organisation: Organisation | null;
  conversation: ConversationDto;
  displayState: ConversationState;
  clientFacts: ClientFacts | null;
  campaigns: readonly CampaignDto[];
  handlerSummary: string;
}) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');
  const latestCampaign = campaigns[0] ?? null;

  return (
    <>
      {/* Section 1: Client information */}
      <div className="flex flex-col gap-3 text-sm">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t('clientTitle')}
        </h3>
        {organisation ? (
          <div className="flex items-start gap-2.5">
            <Avatar size="sm" aria-hidden="true" className="mt-0.5 shrink-0">
              <AvatarFallback>{initialsOf(organisation.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">{organisation.name}</p>
              {clientFacts?.industry ? (
                <p className="text-xs text-muted-foreground">{clientFacts.industry}</p>
              ) : null}
              {clientFacts?.businessLocation ? (
                <p className="text-xs text-muted-foreground">{clientFacts.businessLocation}</p>
              ) : null}
            </div>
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
              <Badge variant={STATE_BADGE[displayState]}>
                {labels(`conversationState.${displayState}`)}
              </Badge>
            </dd>
          </div>
        </dl>
      </div>

      {/* Section 3: Quick actions (real routes only) */}
      {organisation ? (
        <>
          <Separator />
          <div className="flex flex-col gap-2 text-sm">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t('quickActionsTitle')}
            </h3>
            <div className="flex flex-col gap-1.5">
              <Link
                href={
                  latestCampaign
                    ? adminCampaignHref({
                        organisationId: organisation.id,
                        campaignId: latestCampaign.id,
                      })
                    : '/admin/campaign'
                }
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
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
