'use client';

import type { ConversationDto, Message, Organisation } from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useChatRefresh } from '@/app/_components/use-chat-refresh';
import { useWorkspaces } from '@/components/workspace-provider';
import { isNewerConversation, mergeMessages, newestConversation } from '@/lib/chat-refresh';
import {
  ClientChatApiError,
  type ClientConversationDisplayState,
  deriveClientConversationDisplayState,
  fetchConversationDetail,
  fetchOrganisationConversations,
  mapMessageDtoToLogMessage,
  notifyClientChatUpdated,
  sendConversationMessage,
  startOrganisationConversation,
  subscribeClientChatUpdated,
} from '@/lib/client-chat-api';

export type ClientChatWorkspaceEntry = {
  organisation: Organisation;
  conversation: ConversationDto | null;
  messages: Message[];
  lastMessage: Message | null;
  displayState: ClientConversationDisplayState | 'not_started';
  /**
   * `updatedAt` of the conversation when all its messages were last loaded. Sending a message only
   * adds that one message, so it must not move this: something else may still be missing.
   */
  loadedVersion: string | null;
};

export type ClientChatQueryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'no_workspace' }
  | {
      status: 'ready';
      selectedOrganisationId: string;
      entries: ClientChatWorkspaceEntry[];
      activeEntry: ClientChatWorkspaceEntry;
    };

function buildEntry(
  organisation: Organisation,
  conversation: ConversationDto | null,
  messages: Message[],
  loadedVersion: string | null = conversation?.updatedAt ?? null,
): ClientChatWorkspaceEntry {
  const lastMessage =
    messages.filter((message) => message.author !== 'system').at(-1) ?? messages.at(-1) ?? null;
  const displayState = conversation
    ? deriveClientConversationDisplayState(conversation)
    : 'not_started';
  return { organisation, conversation, messages, lastMessage, displayState, loadedVersion };
}

/** The conversation the client chat shows: the website one, or else the most recent. */
async function fetchPreferredConversation(organisationId: string): Promise<ConversationDto | null> {
  const conversations = await fetchOrganisationConversations(organisationId);
  return conversations.find((item) => item.channel === 'website') ?? conversations[0] ?? null;
}

async function loadOrganisationEntry(
  organisation: Organisation,
): Promise<ClientChatWorkspaceEntry> {
  const preferred = await fetchPreferredConversation(organisation.id);
  if (!preferred) {
    return buildEntry(organisation, null, []);
  }
  const detail = await fetchConversationDetail(organisation.id, preferred.id);
  return buildEntry(
    organisation,
    detail.conversation,
    detail.messages.map(mapMessageDtoToLogMessage),
  );
}

/** Loads the entry again only when its conversation changed on the server; otherwise null. */
async function loadChangedEntry(
  entry: ClientChatWorkspaceEntry,
): Promise<ClientChatWorkspaceEntry | null> {
  const latest = await fetchPreferredConversation(entry.organisation.id);
  if (!latest) return null;
  if (
    entry.conversation?.id === latest.id &&
    entry.loadedVersion &&
    !isNewerConversation(latest, { updatedAt: entry.loadedVersion })
  ) {
    return null;
  }
  const detail = await fetchConversationDetail(entry.organisation.id, latest.id);
  return buildEntry(
    entry.organisation,
    detail.conversation,
    detail.messages.map(mapMessageDtoToLogMessage),
  );
}

/** Adds a server answer to the entry on screen, which may have changed while it was loading. */
function mergeEntry(
  shown: ClientChatWorkspaceEntry,
  incoming: ClientChatWorkspaceEntry,
): ClientChatWorkspaceEntry {
  if (!shown.conversation || shown.conversation.id !== incoming.conversation?.id) return incoming;
  return buildEntry(
    shown.organisation,
    newestConversation(shown.conversation, incoming.conversation),
    mergeMessages(shown.messages, incoming.messages),
    incoming.loadedVersion,
  );
}

/**
 * Shared real-API client chat state, send handler, and start handler for `/app/chat` and `FloatingChat`.
 */
export function useClientChat(options: { loadAllOrganisations?: boolean } = {}) {
  const loadAllOrganisations = Boolean(options.loadAllOrganisations);
  const t = useTranslations('clientChat');
  const workspaces = useWorkspaces();

  const [entriesState, setEntriesState] = useState<
    | { status: 'idle' | 'loading' }
    | { status: 'error' }
    | { status: 'ready'; entries: ClientChatWorkspaceEntry[] }
  >({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const [pendingSends, setPendingSends] = useState(0);
  const [starting, setStarting] = useState(false);

  const startingRef = useRef(false);

  const targetOrganisations = useMemo(() => {
    if (workspaces.status !== 'ready') return [];
    if (loadAllOrganisations) return workspaces.organisations;
    return workspaces.selectedOrganisation ? [workspaces.selectedOrganisation] : [];
  }, [
    loadAllOrganisations,
    workspaces.status,
    workspaces.organisations,
    workspaces.selectedOrganisation,
  ]);

  const orgSignature = useMemo(
    () => targetOrganisations.map((org) => org.id).join(','),
    [targetOrganisations],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` and `orgSignature` trigger controlled reloads.
  useEffect(() => {
    if (workspaces.status !== 'ready') {
      setEntriesState({ status: 'idle' });
      return;
    }

    if (targetOrganisations.length === 0) {
      setEntriesState({ status: 'ready', entries: [] });
      return;
    }

    let cancelled = false;
    setEntriesState((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }));

    Promise.all(targetOrganisations.map(loadOrganisationEntry))
      .then((entries) => {
        if (cancelled) return;
        setEntriesState({ status: 'ready', entries });
      })
      .catch(() => {
        if (cancelled) return;
        setEntriesState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [workspaces.status, orgSignature, attempt]);

  const refreshOrganisation = useCallback(
    async (organisationId: string) => {
      const targetOrg = workspaces.organisations.find((org) => org.id === organisationId);
      if (!targetOrg) return;
      try {
        const refreshed = await loadOrganisationEntry(targetOrg);
        setEntriesState((prev) => {
          if (prev.status !== 'ready') return prev;
          const exists = prev.entries.some((entry) => entry.organisation.id === organisationId);
          return {
            status: 'ready',
            entries: exists
              ? prev.entries.map((entry) =>
                  entry.organisation.id === organisationId ? mergeEntry(entry, refreshed) : entry,
                )
              : [...prev.entries, refreshed],
          };
        });
      } catch {
        setAttempt((count) => count + 1);
      }
    },
    [workspaces.organisations],
  );

  useEffect(() => {
    return subscribeClientChatUpdated((organisationId) => {
      if (targetOrganisations.some((org) => org.id === organisationId)) {
        void refreshOrganisation(organisationId);
      }
    });
  }, [targetOrganisations, refreshOrganisation]);

  // Show what staff or the AI wrote, and who is answering, without a reload.
  const refreshEntries = useCallback(async () => {
    if (entriesState.status !== 'ready') return;
    // One workspace that fails to load must not hold back the others.
    const results = await Promise.allSettled(entriesState.entries.map(loadChangedEntry));
    const changedById = new Map<string, ClientChatWorkspaceEntry>();
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) {
        changedById.set(result.value.organisation.id, result.value);
      }
    }
    if (changedById.size === 0) return;
    setEntriesState((prev) => {
      if (prev.status !== 'ready') return prev;
      return {
        status: 'ready',
        entries: prev.entries.map((entry) => {
          const changed = changedById.get(entry.organisation.id);
          return changed ? mergeEntry(entry, changed) : entry;
        }),
      };
    });
  }, [entriesState]);
  useChatRefresh(refreshEntries, entriesState.status === 'ready');

  const chat = useMemo<ClientChatQueryState>(() => {
    if (workspaces.status === 'loading') return { status: 'loading' };
    if (workspaces.status === 'error') return { status: 'error' };
    if (workspaces.organisations.length === 0 || !workspaces.selectedOrganisationId) {
      return { status: 'no_workspace' };
    }
    if (entriesState.status === 'error') {
      return { status: 'error' };
    }
    if (entriesState.status !== 'ready') {
      return { status: 'loading' };
    }

    const activeEntry =
      entriesState.entries.find(
        (entry) => entry.organisation.id === workspaces.selectedOrganisationId,
      ) ?? entriesState.entries[0];

    if (!activeEntry) {
      return { status: 'loading' };
    }

    return {
      status: 'ready',
      selectedOrganisationId: activeEntry.organisation.id,
      entries: entriesState.entries,
      activeEntry,
    };
  }, [workspaces, entriesState]);

  const retry = useCallback(() => {
    if (workspaces.status === 'error') {
      workspaces.retry();
      return;
    }
    setAttempt((count) => count + 1);
  }, [workspaces]);

  const start = useCallback(
    async (organisationId?: string) => {
      const targetOrgId =
        organisationId ?? (chat.status === 'ready' ? chat.selectedOrganisationId : null);
      if (!targetOrgId || startingRef.current) return;

      const targetOrg = workspaces.organisations.find((org) => org.id === targetOrgId);
      if (!targetOrg) return;

      startingRef.current = true;
      setStarting(true);
      try {
        try {
          const started = await startOrganisationConversation(targetOrgId, 'website');
          const nextEntry = buildEntry(
            targetOrg,
            started.conversation,
            started.messages.map(mapMessageDtoToLogMessage),
          );
          setEntriesState((prev) =>
            prev.status === 'ready'
              ? {
                  status: 'ready',
                  entries: prev.entries.map((entry) =>
                    entry.organisation.id === targetOrgId ? nextEntry : entry,
                  ),
                }
              : { status: 'ready', entries: [nextEntry] },
          );
          notifyClientChatUpdated(targetOrgId);
        } catch (error) {
          // If a conversation already exists concurrently (409), load it cleanly instead of failing.
          if (error instanceof ClientChatApiError && error.status === 409) {
            await refreshOrganisation(targetOrgId);
            notifyClientChatUpdated(targetOrgId);
            return;
          }
          toast.error(t('startError'));
        }
      } finally {
        startingRef.current = false;
        setStarting(false);
      }
    },
    [chat, workspaces.organisations, refreshOrganisation, t],
  );

  const send = useCallback(
    async (rawText: string, organisationId?: string) => {
      const trimmed = rawText.trim();
      if (trimmed.length === 0 || chat.status !== 'ready') return;

      const targetOrgId = organisationId ?? chat.selectedOrganisationId;
      const targetEntry = chat.entries.find((entry) => entry.organisation.id === targetOrgId);
      if (!targetEntry?.conversation) return;

      const conversationId = targetEntry.conversation.id;
      setPendingSends((count) => count + 1);
      try {
        const result = await sendConversationMessage(targetOrgId, conversationId, {
          text: trimmed,
        });
        const appended = [result.message, ...(result.aiReply ? [result.aiReply] : [])].map(
          mapMessageDtoToLogMessage,
        );

        setEntriesState((prev) => {
          if (prev.status !== 'ready') return prev;
          return {
            status: 'ready',
            entries: prev.entries.map((entry) => {
              if (entry.organisation.id !== targetOrgId) return entry;
              return mergeEntry(
                entry,
                buildEntry(entry.organisation, result.conversation, appended, entry.loadedVersion),
              );
            }),
          };
        });
        notifyClientChatUpdated(targetOrgId);
      } catch (error) {
        toast.error(t('sendError'));
        throw error;
      } finally {
        setPendingSends((count) => count - 1);
      }
    },
    [chat, t],
  );

  const activeConversation = chat.status === 'ready' ? chat.activeEntry.conversation : null;
  const typing = pendingSends > 0 && activeConversation?.state === 'ai_handling';
  const pending = pendingSends > 0;

  return {
    chat,
    retry,
    send,
    start,
    starting,
    typing,
    pending,
    selectOrganisation: workspaces.selectOrganisation,
  };
}
