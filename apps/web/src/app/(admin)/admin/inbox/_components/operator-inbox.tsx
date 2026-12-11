'use client';

import type { Conversation, ConversationChannel } from '@alias/contracts';
import { ArrowLeft, MessagesSquare, Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getBrief } from '@/lib/data/briefs';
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
import { listClientsFor } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';
import { ChannelIcon } from './channel-icon';

type ChannelFilter = 'all' | ConversationChannel;

const CHANNELS: readonly ChannelFilter[] = ['all', 'website', 'whatsapp', 'messenger'];

const STATE_BADGE = {
  waiting_for_staff: 'warning',
  staff_handling: 'info',
  ai_handling: 'neutral',
} as const;

/** Reads inbox items (newest first with per-staff unread state) and any explicitly selected thread. */
async function readInbox(selectedId: string | null) {
  const [session, items, clients] = await Promise.all([
    getSession(),
    listInboxConversations(),
    listClientsFor(),
  ]);
  const selected =
    selectedId !== null
      ? (items.find((item) => item.conversation.id === selectedId) ?? null)
      : null;
  if (!selected) return { meId: session.persona?.id ?? null, items, clients, open: null };

  const organisation =
    clients.find((client) => client.id === selected.conversation.organisationId) ?? null;
  const run = organisation ? await getCurrentRun(organisation.id) : null;
  const [messages, staff, brief] = await Promise.all([
    getMessages(selected.conversation.id),
    getConversationStaff(selected.conversation.id),
    run ? getBrief(run.id) : null,
  ]);
  return {
    meId: session.persona?.id ?? null,
    items,
    clients,
    open: {
      conversation: selected.conversation,
      unread: selected.unread,
      organisation,
      messages,
      staff,
      brief,
    },
  };
}

/**
 * Full-page Messenger-style operator inbox: **Unread** toggle beside **Inbox**, channel filter
 * tabs (`All`, `Website`, `WhatsApp`, `Messenger`), search, newest-first list, no auto-selection
 * on load, and per-staff read tracking.
 */
export function OperatorInbox({ selectedId }: { selectedId: string | null }) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');
  const switchId = useId();
  const helpId = useId();
  const [switching, setSwitching] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const inbox = useDemoQuery(() => readInbox(selectedId), [selectedId]);

  const openId = inbox.status === 'success' ? (inbox.data.open?.conversation.id ?? null) : null;
  const openIsUnread = inbox.status === 'success' ? (inbox.data.open?.unread ?? false) : false;

  useEffect(() => {
    if (!openId || !openIsUnread) return;
    const timer = setTimeout(() => {
      void markConversationRead({ conversationId: openId });
    }, 20);
    return () => clearTimeout(timer);
  }, [openId, openIsUnread]);

  const items: InboxConversationItem[] = inbox.status === 'success' ? inbox.data.items : [];
  const unreadCount = items.filter((item) => item.unread).length;

  const headerBar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        {inbox.status === 'success' && items.length > 0 ? (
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
      <div className="flex flex-col gap-6">
        {headerBar}
        <LoadingState />
      </div>
    );
  }
  if (inbox.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        {headerBar}
        <ErrorState message={t('loadError')} onRetry={inbox.retry} />
      </div>
    );
  }

  const { meId, clients, open } = inbox.data;

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {headerBar}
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

  const query = searchQuery.trim().toLowerCase();
  const channelCounts: Record<ChannelFilter, number> = {
    all: items.length,
    website: items.filter((item) => item.conversation.channel === 'website').length,
    whatsapp: items.filter((item) => item.conversation.channel === 'whatsapp').length,
    messenger: items.filter((item) => item.conversation.channel === 'messenger').length,
  };

  const filteredItems = items.filter((item) => {
    if (unreadOnly && !item.unread) return false;
    if (channelFilter !== 'all' && item.conversation.channel !== channelFilter) return false;
    if (query.length > 0 && !nameOf(item.conversation).toLowerCase().includes(query)) return false;
    return true;
  });

  function emptyFilterCopy() {
    if (query.length > 0) {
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
        <div className="hidden lg:col-span-3 lg:flex lg:items-start lg:justify-center">
          <EmptyState
            icon={MessagesSquare}
            title={t('noSelectionTitle')}
            description={t('noSelectionDescription')}
          />
        </div>
      );
    }

    const { conversation, organisation, messages, staff, brief } = open;
    const clientName = nameOf(conversation);
    const staffName = (id: string | null) =>
      id === meId
        ? t('you')
        : (staff.find((member) => member.id === id)?.name ?? t('staffFallback'));

    const answering = conversation.state === 'staff_handling';
    const answeringIsMe = answering && conversation.assignedStaffId === meId;
    let switchLabel: string;
    if (answeringIsMe) switchLabel = t('switch.you');
    else if (answering)
      switchLabel = t('switch.other', { name: staffName(conversation.assignedStaffId) });
    else if (conversation.state === 'waiting_for_staff') switchLabel = t('switch.waiting');
    else switchLabel = t('switch.ai');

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

    return (
      <div className="flex flex-col gap-4 lg:col-span-3">
        <Link
          href="/admin/inbox"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-fit lg:hidden')}
        >
          <ArrowLeft aria-hidden="true" />
          <span>{t('backToList')}</span>
        </Link>
        <div className="grid gap-6 lg:grid-cols-3">
          <section
            aria-labelledby="open-conversation"
            className="flex min-w-0 flex-col gap-4 lg:col-span-2"
          >
            <div className="flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="open-conversation" className="font-medium">
                  {clientName}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ChannelIcon channel={conversation.channel} className="size-3.5 shrink-0" />
                  <span>{labels(`channel.${conversation.channel}`)}</span>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  id={switchId}
                  checked={answering}
                  disabled={switching}
                  onCheckedChange={toggleTakeover}
                  aria-describedby={helpId}
                />
                <Label htmlFor={switchId}>{switchLabel}</Label>
              </div>
              <p id={helpId} className="text-xs text-muted-foreground">
                {t('switchHelp')}
              </p>
            </div>
            <ConversationLog
              messages={messages}
              label={t('logLabel', { name: clientName })}
              names={{ client: clientName, ai: t('alias'), staff: staffName }}
              typing={false}
              viewer="staff"
            />
            <ChatComposer
              label={t('composerLabel', { name: clientName })}
              placeholder={t('composerPlaceholder')}
              onSend={send}
              disabledReason={disabledReason}
            />
          </section>

          <aside aria-label={t('sidePanel')} className="flex flex-col gap-4 lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t('clientTitle')}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-start gap-3 text-sm">
                {organisation ? (
                  <>
                    <p>
                      <span className="font-medium">{organisation.name}</span>
                      <br />
                      <span className="text-muted-foreground">{organisation.city}</span>
                    </p>
                    <Link
                      href={`/admin/clients/${organisation.id}`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {t('openClient')}
                    </Link>
                  </>
                ) : (
                  <p className="text-muted-foreground">{t('visitorDescription')}</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t('briefTitle')}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-start gap-3 text-sm">
                {brief ? (
                  <>
                    <ApprovalStatusBadge status={brief.status} />
                    <Link
                      href={`/admin/briefs/${brief.id}`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {t('openBrief', { version: brief.version })}
                    </Link>
                  </>
                ) : (
                  <p className="text-muted-foreground">{t('noBrief')}</p>
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {headerBar}

      <Tabs
        value={channelFilter}
        onValueChange={(value) => setChannelFilter(value as ChannelFilter)}
      >
        <TabsList
          aria-label={t('channelTabsLabel')}
          className="max-w-full justify-start overflow-x-auto"
        >
          {CHANNELS.map((channel) => (
            <TabsTrigger key={channel} value={channel}>
              <ChannelIcon channel={channel} className="size-3.5 shrink-0" />
              <span>{labels(`channel.${channel}`)}</span>
              <Badge variant="neutral">{channelCounts[channel]}</Badge>
            </TabsTrigger>
          ))}
        </TabsList>
        {CHANNELS.map((channel) => (
          <TabsContent key={channel} value={channel} forceMount className="hidden" />
        ))}
      </Tabs>

      <div className="grid gap-6 lg:grid-cols-4">
        <div className={cn('flex flex-col gap-3 lg:col-span-1', open && 'hidden lg:flex')}>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label={t('searchLabel')}
              placeholder={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9"
            />
          </div>

          <nav aria-label={t('listLabel')}>
            {filteredItems.length === 0 ? (
              <EmptyState icon={MessagesSquare} {...emptyFilterCopy()} />
            ) : (
              <ul className="flex flex-col gap-2">
                {filteredItems.map((item) => {
                  const isSelected = open?.conversation.id === item.conversation.id;
                  return (
                    <li key={item.conversation.id}>
                      <Link
                        href={`/admin/inbox?conversation=${item.conversation.id}`}
                        scroll={false}
                        aria-current={isSelected ? 'true' : undefined}
                        className={cn(
                          'flex flex-col items-start gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-muted',
                          isSelected && 'border-primary bg-muted',
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            className={cn(
                              'truncate',
                              item.unread ? 'font-semibold' : 'font-normal',
                            )}
                          >
                            {nameOf(item.conversation)}
                          </span>
                          {item.unread ? (
                            <span className="inline-flex size-2 shrink-0 rounded-full bg-info">
                              <span className="sr-only">{t('unreadLabel')}</span>
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <ChannelIcon
                              channel={item.conversation.channel}
                              className="size-3.5 shrink-0"
                            />
                            <span>{labels(`channel.${item.conversation.channel}`)}</span>
                          </span>
                          <Badge variant={STATE_BADGE[item.conversation.state]}>
                            {labels(`conversationState.${item.conversation.state}`)}
                          </Badge>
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
