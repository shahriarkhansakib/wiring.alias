'use client';

import type { Conversation } from '@alias/contracts';
import { MessagesSquare } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { FloatingChatDrawer } from '@/components/shell/floating-chat-drawer';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  getConversationStaff,
  getMessages,
  handBackConversation,
  listConversations,
  sendMessage,
  takeOverConversation,
} from '@/lib/data/conversations';
import { listClientsFor } from '@/lib/data/organisations';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

const STATE_ORDER: Record<Conversation['state'], number> = {
  waiting_for_staff: 0,
  staff_handling: 1,
  ai_handling: 2,
};

async function readFloatingInbox(selectedId: string | null) {
  const [session, listed, clients] = await Promise.all([
    getSession(),
    listConversations(),
    listClientsFor(),
  ]);
  const conversations = listed.toSorted((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  const selected =
    conversations.find((conversation) => conversation.id === selectedId) ??
    conversations[0] ??
    null;
  if (!selected) return { meId: session.persona?.id ?? null, conversations, clients, open: null };

  const [messages, staff] = await Promise.all([
    getMessages(selected.id),
    getConversationStaff(selected.id),
  ]);
  return {
    meId: session.persona?.id ?? null,
    conversations,
    clients,
    open: { conversation: selected, messages, staff },
  };
}

function AdminFloatingInboxBody({
  composerFieldRef,
}: {
  composerFieldRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useTranslations('adminInbox');
  const tFloat = useTranslations('floatingChat');
  const labels = useTranslations('adminLabels');
  const switchId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const inbox = useDemoQuery(() => readFloatingInbox(selectedId), [selectedId]);

  if (inbox.status === 'loading') return <LoadingState />;
  if (inbox.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={inbox.retry} />;
  }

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
  const { conversation, messages, staff } = open;
  const clientName = nameOf(conversation);
  const staffName = (id: string | null) =>
    id === meId ? t('you') : (staff.find((member) => member.id === id)?.name ?? t('staffFallback'));

  const answering = conversation.state === 'staff_handling';
  const answeringIsMe = answering && conversation.assignedStaffId === meId;
  let switchLabel: string;
  if (answeringIsMe) switchLabel = t('switch.you');
  else if (answering) {
    switchLabel = t('switch.other', { name: staffName(conversation.assignedStaffId) });
  } else if (conversation.state === 'waiting_for_staff') switchLabel = t('switch.waiting');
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-2 border-b border-border pb-3">
        {conversations.length > 1 ? (
          <Select value={conversation.id} onValueChange={setSelectedId}>
            <SelectTrigger aria-label={tFloat('selectConversation')} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {conversations.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {nameOf(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-sm font-medium">{clientName}</p>
        )}
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={switchId} className="text-xs text-muted-foreground">
            {switchLabel}
          </Label>
          <Switch
            id={switchId}
            checked={answering}
            disabled={switching}
            onCheckedChange={toggleTakeover}
          />
        </div>
      </div>

      {/* Keyboard-focusable scroll container so WCAG 2.1.1 / axe scrollable-region-focusable pass. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region requires keyboard focus */}
      <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto pr-1">
        <ConversationLog
          messages={messages}
          label={t('logLabel', { name: clientName })}
          names={{ client: clientName, ai: t('alias'), staff: staffName }}
          typing={false}
          viewer="staff"
        />
      </div>

      <ChatComposer
        label={t('composerLabel', { name: clientName })}
        placeholder={t('composerPlaceholder')}
        onSend={send}
        disabledReason={disabledReason}
        fieldRef={composerFieldRef}
        className="border-t border-border pt-3"
      />
    </div>
  );
}

/**
 * Movable floating inbox trigger and mini dialog for operators and admins (`/admin/*`).
 * Hidden on `/admin/inbox` where the full operator inbox is already open.
 */
export function AdminFloatingChat() {
  const tInbox = useTranslations('adminInbox');
  const tFloat = useTranslations('floatingChat');
  const composerFieldRef = useRef<HTMLTextAreaElement>(null);

  return (
    <FloatingChatDrawer
      hideOnPath="/admin/inbox"
      title={tInbox('title')}
      openLabel={tFloat('openInbox')}
      closeLabel={tFloat('closeInbox')}
      focusTargetRef={composerFieldRef}
    >
      <AdminFloatingInboxBody composerFieldRef={composerFieldRef} />
    </FloatingChatDrawer>
  );
}
