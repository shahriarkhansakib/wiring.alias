import type { ConversationDto, InboxConversationSummaryDto, Message } from '@alias/contracts';

/** How often an open chat asks the server for changes. */
export const CHAT_REFRESH_INTERVAL_MS = 5_000;

type VisibilitySource = Pick<
  Document,
  'visibilityState' | 'addEventListener' | 'removeEventListener'
>;

/**
 * Calls `refresh` every `intervalMs` while the tab is visible, and at once when the tab becomes
 * visible again. A refresh never starts while the previous one still runs. A failed refresh is
 * ignored: the screen keeps what it shows and the next one tries again. Returns a stop function.
 */
export function startChatRefresh(
  refresh: () => Promise<void>,
  intervalMs: number = CHAT_REFRESH_INTERVAL_MS,
  source: VisibilitySource = document,
): () => void {
  let running = false;

  const run = async () => {
    if (running || source.visibilityState !== 'visible') return;
    running = true;
    try {
      await refresh();
    } catch {
      // Keep the messages on screen; the next refresh tries again.
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => void run(), intervalMs);
  const onVisibilityChange = () => void run();
  source.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    clearInterval(timer);
    source.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

/** True when the server changed the conversation after the version we already have. */
export function isNewerConversation(
  candidate: Pick<ConversationDto, 'updatedAt'>,
  current: Pick<ConversationDto, 'updatedAt'>,
): boolean {
  return Date.parse(candidate.updatedAt) > Date.parse(current.updatedAt);
}

/** The newest of two versions of one conversation, so a slow answer can't undo a newer state. */
export function newestConversation(
  current: ConversationDto,
  incoming: ConversationDto,
): ConversationDto {
  return isNewerConversation(current, incoming) ? current : incoming;
}

/** Joins two lists of messages: each message once, in the server's order (`sentAt`, then `id`). */
export function mergeMessages(
  existing: readonly Message[],
  incoming: readonly Message[],
): Message[] {
  const byId = new Map([...existing, ...incoming].map((message) => [message.id, message]));
  return [...byId.values()].sort((a, b) => {
    const difference = Date.parse(a.sentAt) - Date.parse(b.sentAt);
    if (difference !== 0) return difference;
    return a.id < b.id ? -1 : 1;
  });
}

/**
 * The refreshed staff list. A row that changed on screen while the request was running keeps its
 * newer version, and a row that was just read does not turn unread again without a new message.
 */
export function mergeInboxSummaries(
  current: readonly InboxConversationSummaryDto[],
  incoming: readonly InboxConversationSummaryDto[],
): InboxConversationSummaryDto[] {
  const currentById = new Map(current.map((entry) => [entry.conversation.id, entry]));
  return incoming.map((entry) => {
    const shown = currentById.get(entry.conversation.id);
    if (!shown || isNewerConversation(entry.conversation, shown.conversation)) return entry;
    if (isNewerConversation(shown.conversation, entry.conversation)) return shown;
    return { ...entry, unread: entry.unread && shown.unread };
  });
}
