import { describe, expect, it, vi } from 'vitest';
import {
  AdminInboxApiError,
  deriveAdminInboxDisplayState,
  fetchAdminConversationDetail,
  fetchInboxConversations,
  handBackAdminConversation,
  inboxSuggestionsOf,
  mapAdminMessageDtoToLogMessage,
  markAdminConversationRead,
  resolveStaffDisplayName,
  sendAdminStaffMessage,
  takeOverAdminConversation,
} from './admin-inbox-api';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const CONV_ID_1 = '22222222-2222-4222-8222-222222222222';
const CONV_ID_2 = '33333333-3333-4333-8333-333333333333';
const STAFF_1 = '44444444-4444-4444-8444-444444444444';
const STAFF_2 = '55555555-5555-4555-8555-555555555555';
const MSG_ID_1 = '66666666-6666-4666-8666-666666666666';
const MSG_ID_2 = '77777777-7777-4777-8777-777777777777';
const READ_ID = '88888888-8888-4888-8888-888888888888';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeConversation(overrides: Record<string, unknown> = {}) {
  return {
    id: CONV_ID_1,
    organisationId: ORG_ID,
    channel: 'website' as const,
    state: 'ai_handling' as const,
    handlerUserId: null,
    lastMessageAt: '2026-12-20T10:00:00.000Z',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

function makeMessageDto(overrides: Record<string, unknown> = {}) {
  return {
    id: MSG_ID_1,
    organisationId: ORG_ID,
    conversationId: CONV_ID_1,
    author: 'client' as const,
    staffUserId: null,
    text: 'Need Eid campaign help',
    quickReplies: [],
    sentAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

describe('admin-inbox-api', () => {
  it('lists and sorts inbox summaries newest-first across pages', async () => {
    const older = {
      conversation: makeConversation({ id: CONV_ID_1, lastMessageAt: '2026-12-20T08:00:00.000Z' }),
      latestMessage: makeMessageDto({ id: MSG_ID_1, sentAt: '2026-12-20T08:00:00.000Z' }),
      unread: true,
    };
    const newer = {
      conversation: makeConversation({
        id: CONV_ID_2,
        channel: 'whatsapp',
        lastMessageAt: '2026-12-20T11:00:00.000Z',
      }),
      latestMessage: makeMessageDto({
        id: MSG_ID_2,
        conversationId: CONV_ID_2,
        sentAt: '2026-12-20T11:00:00.000Z',
      }),
      unread: false,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          items: [older],
          pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [newer],
          pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
        }),
      );

    const items = await fetchInboxConversations(fetchMock);
    expect(items.map((item) => item.conversation.id)).toEqual([CONV_ID_2, CONV_ID_1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fetches detail, runs takeover/hand-back, sends staff reply, and marks read', async () => {
    const conv = makeConversation();
    const msg = makeMessageDto();
    const staffConv = makeConversation({ state: 'staff_handling', handlerUserId: STAFF_1 });
    const tookOverNotice = makeMessageDto({
      id: MSG_ID_2,
      author: 'system',
      text: 'Nusrat Jahan from Alias took over the conversation',
      sentAt: '2026-12-20T10:05:00.000Z',
    });
    const staffReply = makeMessageDto({
      id: '99999999-9999-4999-8999-999999999999',
      author: 'staff',
      staffUserId: STAFF_1,
      text: 'Looking into this now.',
      sentAt: '2026-12-20T10:06:00.000Z',
    });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ conversation: conv, messages: [msg] }))
      .mockResolvedValueOnce(
        jsonResponse({ conversation: staffConv, systemMessage: tookOverNotice }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ conversation: staffConv, message: staffReply, aiReply: null }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversation: conv,
          systemMessage: makeMessageDto({
            author: 'system',
            text: 'Nusrat Jahan handed the conversation back to the AI',
          }),
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          read: {
            id: READ_ID,
            organisationId: ORG_ID,
            conversationId: CONV_ID_1,
            staffUserId: STAFF_1,
            lastReadAt: '2026-12-20T10:07:00.000Z',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'CONFLICT', message: 'Already held' } }, 409),
      );

    const detail = await fetchAdminConversationDetail(ORG_ID, CONV_ID_1, fetchMock);
    expect(detail.messages).toHaveLength(1);

    const tookOver = await takeOverAdminConversation(ORG_ID, CONV_ID_1, fetchMock);
    expect(tookOver.conversation.state).toBe('staff_handling');

    const sent = await sendAdminStaffMessage(
      ORG_ID,
      CONV_ID_1,
      { text: '  Looking into this now.  ', staffUserId: STAFF_1 },
      fetchMock,
    );
    expect(sent.message.staffUserId).toBe(STAFF_1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `/api/v1/organisations/${ORG_ID}/conversations/${CONV_ID_1}/messages`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          text: 'Looking into this now.',
          author: 'staff',
          staffUserId: STAFF_1,
        }),
      }),
    );

    const handedBack = await handBackAdminConversation(ORG_ID, CONV_ID_1, fetchMock);
    expect(handedBack.conversation.state).toBe('ai_handling');

    const marked = await markAdminConversationRead(ORG_ID, CONV_ID_1, fetchMock);
    expect(marked.read.staffUserId).toBe(STAFF_1);

    await expect(takeOverAdminConversation(ORG_ID, CONV_ID_1, fetchMock)).rejects.toBeInstanceOf(
      AdminInboxApiError,
    );
  });

  it('maps staff display names, handler states, and suggestions a -> d priority', () => {
    const notice = mapAdminMessageDtoToLogMessage(
      makeMessageDto({
        id: MSG_ID_2,
        author: 'system',
        text: 'Nusrat Jahan from Alias took over the conversation',
      }),
    );
    expect(
      resolveStaffDisplayName(STAFF_1, {
        meId: STAFF_1,
        handlerUserId: STAFF_1,
        messages: [notice],
        youLabel: 'You',
        fallbackLabel: 'Alias team',
      }),
    ).toBe('You');
    expect(
      resolveStaffDisplayName(STAFF_1, {
        meId: STAFF_2,
        handlerUserId: STAFF_1,
        messages: [notice],
        youLabel: 'You',
        fallbackLabel: 'Alias team',
      }),
    ).toBe('Nusrat Jahan');

    expect(deriveAdminInboxDisplayState(makeConversation({ state: 'ai_handling' }))).toBe(
      'ai_handling',
    );
    expect(
      deriveAdminInboxDisplayState(
        makeConversation({ state: 'staff_handling', handlerUserId: STAFF_1 }),
      ),
    ).toBe('staff_handling');
    expect(
      deriveAdminInboxDisplayState(
        makeConversation({ state: 'staff_handling', handlerUserId: null }),
      ),
    ).toBe('waiting_for_staff');

    const clientMsg = mapAdminMessageDtoToLogMessage(makeMessageDto());
    expect(
      inboxSuggestionsOf({ conversationState: 'ai_handling', messages: [clientMsg] }).kind,
    ).toBe('ai_answering');
    expect(
      inboxSuggestionsOf({ conversationState: 'staff_handling', messages: [clientMsg] }).kind,
    ).toBe('reply_needed');
  });
});
