import { describe, expect, it } from 'vitest';
import {
  ConversationDtoSchema,
  ListInboxConversationsQuerySchema,
  ListMessagesQuerySchema,
  MESSAGE_TEXT_MAX_LENGTH,
  MessageDtoSchema,
  PersistedConversationStateSchema,
  SendMessageRequestSchema,
  StartConversationRequestSchema,
} from './conversations-api.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000001';
const CONV_ID = '01955e6a-0000-7000-8000-000000000002';
const MSG_ID = '01955e6a-0000-7000-8000-000000000003';
const STAFF_ID = '01955e6a-0000-7000-8000-000000000004';
const NOW = '2026-12-20T10:00:00.000Z';

describe('conversations-api contracts', () => {
  describe('happy paths', () => {
    it('accepts valid persisted conversation states, channels, and DTOs', () => {
      expect(
        ConversationDtoSchema.parse({
          id: CONV_ID,
          organisationId: ORG_ID,
          channel: 'instagram',
          state: 'staff_handling',
          handlerUserId: STAFF_ID,
          lastMessageAt: NOW,
          createdAt: NOW,
          updatedAt: NOW,
        }).channel,
      ).toBe('instagram');

      expect(
        MessageDtoSchema.parse({
          id: MSG_ID,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          author: 'staff',
          staffUserId: STAFF_ID,
          text: 'Hello from Alias staff',
          quickReplies: [],
          sentAt: NOW,
        }).author,
      ).toBe('staff');
    });

    it('defaults StartConversationRequest channel to website and parses SendMessageRequest', () => {
      expect(StartConversationRequestSchema.parse({})).toEqual({ channel: 'website' });
      expect(StartConversationRequestSchema.parse({ channel: 'whatsapp' })).toEqual({
        channel: 'whatsapp',
      });
      expect(SendMessageRequestSchema.parse({ text: '  Need Eid campaign ads  ' })).toEqual({
        text: 'Need Eid campaign ads',
      });
      expect(
        SendMessageRequestSchema.parse({
          text: 'Reply',
          author: 'staff',
          staffUserId: STAFF_ID,
        }),
      ).toEqual({
        text: 'Reply',
        author: 'staff',
        staffUserId: STAFF_ID,
      });
    });

    it('parses inbox query booleans accurately including "false"', () => {
      expect(
        ListInboxConversationsQuerySchema.parse({
          channel: 'messenger',
          state: 'ai_handling',
          unreadOnly: 'false',
          page: '2',
          limit: '10',
        }),
      ).toEqual({
        channel: 'messenger',
        state: 'ai_handling',
        unreadOnly: false,
        page: 2,
        limit: 10,
      });
    });
  });

  describe('error cases', () => {
    it('rejects waiting_for_staff state and invalid channels', () => {
      expect(PersistedConversationStateSchema.safeParse('waiting_for_staff').success).toBe(false);
      expect(StartConversationRequestSchema.safeParse({ channel: 'telegram' }).success).toBe(false);
    });

    it('rejects blank or over-limit message text and inconsistent author/staffUserId pairs', () => {
      expect(SendMessageRequestSchema.safeParse({ text: '   ' }).success).toBe(false);
      expect(
        SendMessageRequestSchema.safeParse({ text: 'x'.repeat(MESSAGE_TEXT_MAX_LENGTH + 1) })
          .success,
      ).toBe(false);
      expect(
        SendMessageRequestSchema.safeParse({ text: 'Hi', author: 'staff', staffUserId: null })
          .success,
      ).toBe(false);
      expect(
        SendMessageRequestSchema.safeParse({
          text: 'Hi',
          author: 'client',
          staffUserId: STAFF_ID,
        }).success,
      ).toBe(false);
      expect(
        SendMessageRequestSchema.safeParse({
          text: 'Hi',
          staffUserId: STAFF_ID,
        }).success,
      ).toBe(false);
      expect(
        MessageDtoSchema.safeParse({
          id: MSG_ID,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          author: 'client',
          staffUserId: STAFF_ID,
          text: 'Invalid',
          quickReplies: [],
          sentAt: NOW,
        }).success,
      ).toBe(false);
    });

    it('rejects mismatched message cursor parameters', () => {
      expect(ListMessagesQuerySchema.safeParse({ beforeSentAt: NOW }).success).toBe(false);
      expect(ListMessagesQuerySchema.safeParse({ beforeId: MSG_ID }).success).toBe(false);
    });
  });
});
