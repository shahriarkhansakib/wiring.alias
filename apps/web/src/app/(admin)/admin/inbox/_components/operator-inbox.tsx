'use client';

import type { Conversation } from '@alias/contracts';
import { MessagesSquare } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { getBrief } from '@/lib/data/briefs';
import {
  getConversationStaff,
  getMessages,
  handBackConversation,
  listConversations,
  sendMessage,
  takeOverConversation,
} from '@/lib/data/conversations';
import { listClientsFor } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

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

/** The list, the selected conversation (the URL's, else the first) and what the panels show. */
async function readInbox(selectedId: string | null) {
  const [session, listed, clients] = await Promise.all([
    getSession(),
    listConversations(),
    listClientsFor(),
  ]);
  const conversations = listed.toSorted((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  // An unknown id, or one the persona may not see, is never in the list: show the first instead.
  const selected =
    conversations.find((conversation) => conversation.id === selectedId) ??
    conversations[0] ??
    null;
  if (!selected) return { meId: session.persona?.id ?? null, conversations, clients, open: null };

  const organisation = clients.find((client) => client.id === selected.organisationId) ?? null;
  const run = organisation ? await getCurrentRun(organisation.id) : null;
  const [messages, staff, brief] = await Promise.all([
    getMessages(selected.id),
    getConversationStaff(selected.id),
    run ? getBrief(run.id) : null,
  ]);
  return {
    meId: session.persona?.id ?? null,
    conversations,
    clients,
    open: { conversation: selected, organisation, messages, staff, brief },
  };
}

/**
 * The operator inbox: the conversation list with each one's state, the selected conversation
 * (`ChatBubble viewer="staff"`), the takeover `Switch`, the staff composer (enabled once this
 * staff member has taken over) and a side panel with the client and the draft brief.
 */
export function OperatorInbox({ selectedId }: { selectedId: string | null }) {
  const t = useTranslations('adminInbox');
  const labels = useTranslations('adminLabels');
  const switchId = useId();
  const helpId = useId();
  const [switching, setSwitching] = useState(false);
  const inbox = useDemoQuery(() => readInbox(selectedId), [selectedId]);

  if (inbox.status === 'loading') return <LoadingState />;
  if (inbox.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={inbox.retry} />;

  const { meId, conversations, clients, open } = inbox.data;
  if (!open) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title={t('emptyTitle')}
        description={t('emptyDescription')}
      />
    );
  }

  const nameOf = (conversation: Conversation) =>
    clients.find((client) => client.id === conversation.organisationId)?.name ??
    labels('newVisitor');
  const { conversation, organisation, messages, staff, brief } = open;
  const clientName = nameOf(conversation);
  const staffName = (id: string | null) =>
    id === meId ? t('you') : (staff.find((member) => member.id === id)?.name ?? t('staffFallback'));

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
    <div className="grid gap-6 lg:grid-cols-4">
      <nav aria-label={t('listLabel')} className="lg:col-span-1">
        <ul className="flex flex-col gap-2">
          {conversations.map((item) => {
            const isSelected = item.id === conversation.id;
            return (
              <li key={item.id}>
                <Link
                  href={`/admin/inbox?conversation=${item.id}`}
                  scroll={false}
                  aria-current={isSelected ? 'true' : undefined}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-muted',
                    isSelected && 'border-primary bg-muted font-medium',
                  )}
                >
                  <span>{nameOf(item)}</span>
                  <Badge variant={STATE_BADGE[item.state]}>
                    {labels(`conversationState.${item.state}`)}
                  </Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section
        aria-labelledby="open-conversation"
        className="flex min-w-0 flex-col gap-4 lg:col-span-2"
      >
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <h2 id="open-conversation" className="font-medium">
            {clientName}
          </h2>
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
  );
}
