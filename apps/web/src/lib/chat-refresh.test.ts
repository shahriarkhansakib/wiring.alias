import type { ConversationDto, InboxConversationSummaryDto, Message } from '@alias/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHAT_REFRESH_INTERVAL_MS,
  mergeInboxSummaries,
  mergeMessages,
  newestConversation,
  startChatRefresh,
} from './chat-refresh';

const ORG_ID = '01955e6a-0000-7000-8000-000000000001';
const CONV_ID = '01955e6a-0000-7000-8000-000000000002';

const at = (second: number) => new Date(Date.UTC(2026, 11, 26, 6, 0, second)).toISOString();

function message(id: string, second: number): Message {
  return {
    id,
    conversationId: CONV_ID,
    author: 'client',
    staffId: null,
    text: `Message ${id}`,
    sentAt: at(second),
    quickReplies: [],
  };
}

function conversation(second: number, overrides: Partial<ConversationDto> = {}): ConversationDto {
  return {
    id: CONV_ID,
    organisationId: ORG_ID,
    channel: 'website',
    state: 'ai_handling',
    handlerUserId: null,
    lastMessageAt: at(second),
    createdAt: at(0),
    updatedAt: at(second),
    ...overrides,
  };
}

function summary(second: number, unread: boolean, id = CONV_ID): InboxConversationSummaryDto {
  return { conversation: conversation(second, { id }), latestMessage: null, unread };
}

/** Stands in for `document`: a tab that can be hidden and shown. */
function fakeTab() {
  const target = new EventTarget();
  const tab = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    show(state: DocumentVisibilityState) {
      tab.visibilityState = state;
      target.dispatchEvent(new Event('visibilitychange'));
    },
  };
  return tab;
}

const idsOf = (messages: Message[]) => messages.map((item) => item.id);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('chat refresh', () => {
  describe('happy paths', () => {
    it('refreshes once per interval while the tab is visible, until it is stopped', async () => {
      const refresh = vi.fn(async () => {});
      const stop = startChatRefresh(refresh, CHAT_REFRESH_INTERVAL_MS, fakeTab());

      await vi.advanceTimersByTimeAsync(CHAT_REFRESH_INTERVAL_MS * 2);
      expect(refresh).toHaveBeenCalledTimes(2);

      stop();
      await vi.advanceTimersByTimeAsync(CHAT_REFRESH_INTERVAL_MS * 2);
      expect(refresh).toHaveBeenCalledTimes(2);
    });

    it('adds a new message after the ones on screen', () => {
      expect(idsOf(mergeMessages([message('a', 1)], [message('a', 1), message('b', 2)]))).toEqual([
        'a',
        'b',
      ]);
    });

    it('takes a changed row, its unread mark and a new conversation into the staff list', () => {
      const merged = mergeInboxSummaries(
        [summary(1, false)],
        [summary(2, true), summary(1, true, 'new-conversation')],
      );
      expect(merged.map((entry) => [entry.conversation.id, entry.unread])).toEqual([
        [CONV_ID, true],
        ['new-conversation', true],
      ]);
    });
  });

  describe('edge cases', () => {
    it('sends nothing from a hidden tab and refreshes at once when it is shown again', async () => {
      const refresh = vi.fn(async () => {});
      const tab = fakeTab();
      const stop = startChatRefresh(refresh, CHAT_REFRESH_INTERVAL_MS, tab);

      tab.show('hidden');
      await vi.advanceTimersByTimeAsync(CHAT_REFRESH_INTERVAL_MS * 3);
      expect(refresh).not.toHaveBeenCalled();

      tab.show('visible');
      expect(refresh).toHaveBeenCalledTimes(1);
      stop();
    });

    it('does not start a refresh while a slow one still runs', async () => {
      let finish = () => {};
      const refresh = vi.fn(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      );
      const stop = startChatRefresh(refresh, CHAT_REFRESH_INTERVAL_MS, fakeTab());

      await vi.advanceTimersByTimeAsync(CHAT_REFRESH_INTERVAL_MS * 3);
      expect(refresh).toHaveBeenCalledTimes(1);

      finish();
      await vi.advanceTimersByTimeAsync(CHAT_REFRESH_INTERVAL_MS);
      expect(refresh).toHaveBeenCalledTimes(2);
      stop();
    });

    it('shows a message once and sorts by time, then by id', () => {
      const merged = mergeMessages(
        [message('d', 3)],
        [message('c', 2), message('b', 2), message('a', 1), message('d', 3)],
      );
      expect(idsOf(merged)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('keeps a takeover when an older answer arrives after it', () => {
      const takenOver = conversation(5, { state: 'staff_handling', handlerUserId: ORG_ID });
      expect(newestConversation(takenOver, conversation(4))).toBe(takenOver);

      const shown = { conversation: takenOver, latestMessage: null, unread: false };
      expect(mergeInboxSummaries([shown], [summary(4, true)])).toEqual([shown]);
    });

    it('keeps a row read when the answer was made before it was read', () => {
      expect(mergeInboxSummaries([summary(1, false)], [summary(1, true)])[0]?.unread).toBe(false);
    });

    it('marks a row read when it was read in another window', () => {
      expect(mergeInboxSummaries([summary(1, true)], [summary(1, false)])[0]?.unread).toBe(false);
    });

    it('drops a conversation the server no longer lists', () => {
      expect(mergeInboxSummaries([summary(1, false)], [])).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('tries again at the next interval after a failed refresh', async () => {
      const refresh = vi
        .fn<() => Promise<void>>()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue();
      const stop = startChatRefresh(refresh, CHAT_REFRESH_INTERVAL_MS, fakeTab());

      await vi.advanceTimersByTimeAsync(CHAT_REFRESH_INTERVAL_MS * 2);
      expect(refresh).toHaveBeenCalledTimes(2);
      stop();
    });
  });
});
