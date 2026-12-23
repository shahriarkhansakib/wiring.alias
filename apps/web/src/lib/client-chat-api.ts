import {
  type ConversationChannel,
  type ConversationDto,
  ConversationOrganisationParamsSchema,
  ConversationParamsSchema,
  CreateKnowledgeFactRequestSchema,
  type GetConversationDetailResponse,
  GetConversationDetailResponseSchema,
  type KnowledgeFactDto,
  KnowledgeFactResponseSchema,
  ListConversationMessagesResponseSchema,
  type ListMessagesQuery,
  ListMessagesQuerySchema,
  ListOrganisationConversationsResponseSchema,
  type Message,
  type MessageDto,
  SendMessageRequestSchema,
  type SendMessageResponse,
  SendMessageResponseSchema,
  StartConversationRequestSchema,
  type StartConversationResponse,
  StartConversationResponseSchema,
} from '@alias/contracts';

export const CLIENT_CHAT_UPDATED_EVENT = 'alias:client-chat-updated';

export type ClientConversationDisplayState = 'ai_handling' | 'waiting_for_staff' | 'staff_handling';

export class ClientChatApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null = null, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'ClientChatApiError';
    this.status = status;
    this.code = code;
  }
}

type FetchFn = typeof fetch;

async function fetchJson(
  url: string,
  init: RequestInit | undefined,
  fetchImpl: FetchFn,
): Promise<Response> {
  return fetchImpl(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
  });
}

async function readApiError(
  response: Response,
): Promise<{ code: string | null; message: string | undefined }> {
  try {
    const payload: unknown = await response.json();
    if (
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      payload.error &&
      typeof payload.error === 'object'
    ) {
      const err = payload.error as { code?: unknown; message?: unknown };
      return {
        code: typeof err.code === 'string' ? err.code : null,
        message: typeof err.message === 'string' ? err.message : undefined,
      };
    }
  } catch {
    // Ignore non-JSON error responses.
  }
  return { code: null, message: undefined };
}

async function throwApiError(response: Response): Promise<never> {
  const { code, message } = await readApiError(response);
  throw new ClientChatApiError(response.status, code, message);
}

/** Converts an API `MessageDto` into the shared `Message` shape rendered by `ConversationLog`. */
export function mapMessageDtoToLogMessage(dto: MessageDto): Message {
  return {
    id: dto.id,
    conversationId: dto.conversationId,
    author: dto.author,
    staffId: dto.staffUserId,
    text: dto.text,
    sentAt: dto.sentAt,
    quickReplies: [...dto.quickReplies],
  };
}

/** Maps persisted conversation fields into the UI handler state. */
export function deriveClientConversationDisplayState(
  conversation: ConversationDto,
): ClientConversationDisplayState {
  if (conversation.state === 'ai_handling') {
    return 'ai_handling';
  }
  return conversation.handlerUserId ? 'staff_handling' : 'waiting_for_staff';
}

/** Notifies mounted chat listeners (`FloatingChat`, `/app/chat`) that an organisation's thread changed. */
export function notifyClientChatUpdated(organisationId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLIENT_CHAT_UPDATED_EVENT, { detail: { organisationId } }));
}

export function subscribeClientChatUpdated(listener: (organisationId: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ organisationId?: string }>;
    if (custom.detail?.organisationId) {
      listener(custom.detail.organisationId);
    }
  };
  window.addEventListener(CLIENT_CHAT_UPDATED_EVENT, handler);
  return () => {
    window.removeEventListener(CLIENT_CHAT_UPDATED_EVENT, handler);
  };
}

/** Lists conversations belonging to an organisation (sorted newest first by lastMessageAt). */
export async function fetchOrganisationConversations(
  organisationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ConversationDto[]> {
  const { id } = ConversationOrganisationParamsSchema.parse({ id: organisationId });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/conversations`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ListOrganisationConversationsResponseSchema.parse(payload).items;
}

/** Starts a new conversation for an organisation (default channel: `website`). */
export async function startOrganisationConversation(
  organisationId: string,
  channel: ConversationChannel = 'website',
  fetchImpl: FetchFn = fetch,
): Promise<StartConversationResponse> {
  const { id } = ConversationOrganisationParamsSchema.parse({ id: organisationId });
  const body = StartConversationRequestSchema.parse({ channel });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/conversations`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return StartConversationResponseSchema.parse(payload);
}

/** Fetches a conversation and its chronological messages. */
export async function fetchConversationDetail(
  organisationId: string,
  conversationId: string,
  query?: ListMessagesQuery,
  fetchImpl: FetchFn = fetch,
): Promise<GetConversationDetailResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const validatedQuery = query ? ListMessagesQuerySchema.parse(query) : undefined;
  const search = new URLSearchParams();
  if (validatedQuery?.limit !== undefined) search.set('limit', String(validatedQuery.limit));
  if (validatedQuery?.beforeSentAt) search.set('beforeSentAt', validatedQuery.beforeSentAt);
  if (validatedQuery?.beforeId) search.set('beforeId', validatedQuery.beforeId);
  const qs = search.toString();
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}${qs ? `?${qs}` : ''}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return GetConversationDetailResponseSchema.parse(payload);
}

/** Fetches messages for a conversation. */
export async function fetchConversationMessages(
  organisationId: string,
  conversationId: string,
  query?: ListMessagesQuery,
  fetchImpl: FetchFn = fetch,
): Promise<MessageDto[]> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const validatedQuery = query ? ListMessagesQuerySchema.parse(query) : undefined;
  const search = new URLSearchParams();
  if (validatedQuery?.limit !== undefined) search.set('limit', String(validatedQuery.limit));
  if (validatedQuery?.beforeSentAt) search.set('beforeSentAt', validatedQuery.beforeSentAt);
  if (validatedQuery?.beforeId) search.set('beforeId', validatedQuery.beforeId);
  const qs = search.toString();
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}/messages${qs ? `?${qs}` : ''}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ListConversationMessagesResponseSchema.parse(payload).items;
}

/** Sends a client message in an existing conversation and returns saved message + optional AI reply. */
export async function sendConversationMessage(
  organisationId: string,
  conversationId: string,
  input: { text: string },
  fetchImpl: FetchFn = fetch,
): Promise<SendMessageResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const body = SendMessageRequestSchema.parse({ text: input.text, author: 'client' });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}/messages`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return SendMessageResponseSchema.parse(payload);
}

/** Persists a chat-sourced KnowledgeFact (`source: 'chat'`) for the signed-in client's organisation. */
export async function createChatKnowledgeFact(
  organisationId: string,
  input: { statement: string; campaignId?: string | null },
  fetchImpl: FetchFn = fetch,
): Promise<KnowledgeFactDto> {
  const { id } = ConversationOrganisationParamsSchema.parse({ id: organisationId });
  const body = CreateKnowledgeFactRequestSchema.parse({
    statement: input.statement,
    campaignId: input.campaignId ?? null,
    source: 'chat',
  });
  const response = await fetchJson(
    `/api/v1/organisations/${id}/knowledge-facts`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return KnowledgeFactResponseSchema.parse(payload).fact;
}
