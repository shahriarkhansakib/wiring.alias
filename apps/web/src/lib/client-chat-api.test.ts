import type { ConversationDto } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  type ClientChatApiError,
  createChatKnowledgeFact,
  deriveClientConversationDisplayState,
  fetchConversationDetail,
  fetchConversationMessages,
  fetchOrganisationConversations,
  mapMessageDtoToLogMessage,
  sendConversationMessage,
  startOrganisationConversation,
} from './client-chat-api';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const CONV_ID = '01955e6a-0000-7000-8000-000000000020';
const MSG_1_ID = '01955e6a-0000-7000-8000-000000000030';
const MSG_2_ID = '01955e6a-0000-7000-8000-000000000031';
const STAFF_ID = '01955e6a-0000-7000-8000-000000000040';
const NOW = '2026-12-20T10:00:00.000Z';

function makeConversationDto(overrides: Partial<ConversationDto> = {}): ConversationDto {
  return {
    id: CONV_ID,
    organisationId: ORG_ID,
    channel: 'website',
    state: 'ai_handling',
    handlerUserId: null,
    lastMessageAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeMessageDto(overrides: Record<string, unknown> = {}) {
  return {
    id: MSG_1_ID,
    organisationId: ORG_ID,
    conversationId: CONV_ID,
    author: 'ai',
    staffUserId: null,
    text: 'Welcome to Alias!',
    quickReplies: [],
    sentAt: NOW,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('client-chat-api', () => {
  it('fetches organisation conversations, detail, and messages and maps staffUserId -> staffId', async () => {
    const conv = makeConversationDto();
    const staffMsg = makeMessageDto({
      id: MSG_2_ID,
      author: 'staff',
      staffUserId: STAFF_ID,
      text: 'Checking your brief now.',
    });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ items: [conv] }))
      .mockResolvedValueOnce(
        jsonResponse({ conversation: conv, messages: [makeMessageDto(), staffMsg] }),
      )
      .mockResolvedValueOnce(jsonResponse({ items: [staffMsg] }));

    const list = await fetchOrganisationConversations(ORG_ID, fetchMock);
    expect(list).toHaveLength(1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/v1/organisations/${ORG_ID}/conversations`,
      expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' }),
    );

    const detail = await fetchConversationDetail(ORG_ID, CONV_ID, undefined, fetchMock);
    expect(detail.messages).toHaveLength(2);

    const messages = await fetchConversationMessages(ORG_ID, CONV_ID, { limit: 20 }, fetchMock);
    expect(messages[0]?.staffUserId).toBe(STAFF_ID);

    const mapped = mapMessageDtoToLogMessage(staffMsg as never);
    expect(mapped.staffId).toBe(STAFF_ID);
  });

  it('starts a conversation, sends client messages, and creates chat knowledge facts', async () => {
    const conv = makeConversationDto();
    const greeting = makeMessageDto();
    const sent = makeMessageDto({ id: MSG_2_ID, author: 'client', text: 'Need help with cakes' });
    const aiReply = makeMessageDto({
      id: '01955e6a-0000-7000-8000-000000000032',
      author: 'ai',
      text: 'Thanks for your message!',
    });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ conversation: conv, messages: [greeting] }, 201))
      .mockResolvedValueOnce(jsonResponse({ conversation: conv, message: sent, aiReply }, 201))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            fact: {
              id: '01955e6a-0000-7000-8000-000000000050',
              organisationId: ORG_ID,
              campaignId: null,
              statement: 'Sells custom cakes',
              source: 'chat',
              createdByUserId: STAFF_ID,
              learnedAt: NOW,
            },
          },
          201,
        ),
      );

    const started = await startOrganisationConversation(ORG_ID, 'website', fetchMock);
    expect(started.messages).toHaveLength(1);

    const sentRes = await sendConversationMessage(
      ORG_ID,
      CONV_ID,
      { text: '  Need help with cakes  ' },
      fetchMock,
    );
    expect(sentRes.message.text).toBe('Need help with cakes');
    expect(sentRes.aiReply?.author).toBe('ai');

    const fact = await createChatKnowledgeFact(
      ORG_ID,
      { statement: 'Sells custom cakes' },
      fetchMock,
    );
    expect(fact.source).toBe('chat');
  });

  it('derives display state cleanly and throws structured ClientChatApiError on non-ok responses', async () => {
    expect(
      deriveClientConversationDisplayState(makeConversationDto({ state: 'ai_handling' })),
    ).toBe('ai_handling');
    expect(
      deriveClientConversationDisplayState(
        makeConversationDto({ state: 'staff_handling', handlerUserId: null }),
      ),
    ).toBe('waiting_for_staff');
    expect(
      deriveClientConversationDisplayState(
        makeConversationDto({ state: 'staff_handling', handlerUserId: STAFF_ID }),
      ),
    ).toBe('staff_handling');

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'CONFLICT', message: 'Conversation already exists.' } }, 409),
      );

    await expect(startOrganisationConversation(ORG_ID, 'website', fetchMock)).rejects.toMatchObject(
      {
        name: 'ClientChatApiError',
        status: 409,
        code: 'CONFLICT',
        message: 'Conversation already exists.',
      } satisfies Partial<ClientChatApiError>,
    );

    await expect(sendConversationMessage(ORG_ID, CONV_ID, { text: '   ' })).rejects.toThrow();
  });
});
