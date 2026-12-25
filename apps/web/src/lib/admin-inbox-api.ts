import {
  type ConversationDto,
  ConversationParamsSchema,
  type ConversationState,
  type ConversationStateTransitionResponse,
  ConversationStateTransitionResponseSchema,
  type GetConversationDetailResponse,
  GetConversationDetailResponseSchema,
  type InboxConversationSummaryDto,
  type ListInboxConversationsResponse,
  ListInboxConversationsResponseSchema,
  type MarkConversationReadResponse,
  MarkConversationReadResponseSchema,
  type Message,
  type MessageDto,
  type PersistedConversationState,
  SendMessageRequestSchema,
  type SendMessageResponse,
  SendMessageResponseSchema,
} from '@alias/contracts';

const PAGE_LIMIT = 100;
const DETAIL_MESSAGES_LIMIT = 100;
const TAKEOVER_NOTICE_SUFFIX = ' from Alias took over the conversation';

export class AdminInboxApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null = null, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'AdminInboxApiError';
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
  throw new AdminInboxApiError(response.status, code, message);
}

/** Converts an API `MessageDto` into the `Message` shape rendered by `ConversationLog`. */
export function mapAdminMessageDtoToLogMessage(dto: MessageDto): Message {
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

/** Derives UI conversation state (`ai_handling`, `waiting_for_staff`, or `staff_handling`). */
export function deriveAdminInboxDisplayState(conversation: ConversationDto): ConversationState {
  if (conversation.state === 'ai_handling') {
    return 'ai_handling';
  }
  return conversation.handlerUserId ? 'staff_handling' : 'waiting_for_staff';
}

/** Resolves the display name of a staff user id using the current user id and takeover notices. */
export function resolveStaffDisplayName(
  staffId: string | null,
  options: {
    meId: string | null;
    handlerUserId: string | null;
    messages: readonly Message[];
    youLabel: string;
    fallbackLabel: string;
  },
): string {
  if (!staffId) return options.fallbackLabel;
  if (options.meId && staffId === options.meId) return options.youLabel;
  if (options.handlerUserId && staffId === options.handlerUserId) {
    const takeoverNotice = options.messages.findLast(
      (message) => message.author === 'system' && message.text.endsWith(TAKEOVER_NOTICE_SUFFIX),
    );
    if (takeoverNotice) {
      const candidate = takeoverNotice.text.slice(0, -TAKEOVER_NOTICE_SUFFIX.length).trim();
      if (candidate.length > 0) return candidate;
    }
  }
  return options.fallbackLabel;
}

export type InboxSuggestionView =
  | { kind: 'empty' }
  | { kind: 'awaiting_client'; lastStaffMessage: Message }
  | { kind: 'ai_answering' }
  | { kind: 'reply_needed'; latestClient: Message };

/**
 * Derives the staff Inbox Suggestions state in strict priority order (a -> d), ignoring
 * `system` notices so takeover/status messages never mask who spoke last.
 */
export function inboxSuggestionsOf({
  conversationState,
  messages,
}: {
  conversationState: ConversationState | PersistedConversationState;
  messages: readonly Message[];
}): InboxSuggestionView {
  const nonSystem = messages.filter((message) => message.author !== 'system');
  const lastNonSystem = nonSystem.at(-1) ?? null;
  const latestClient = nonSystem.findLast((message) => message.author === 'client') ?? null;

  if (!latestClient) {
    return { kind: 'empty' };
  }
  if (lastNonSystem?.author === 'staff') {
    return { kind: 'awaiting_client', lastStaffMessage: lastNonSystem };
  }
  if (conversationState === 'ai_handling') {
    return { kind: 'ai_answering' };
  }
  return { kind: 'reply_needed', latestClient };
}

/** Sorts Inbox summary rows newest first by `lastMessageAt`, tie-breaking by conversation id. */
export function sortInboxSummariesNewestFirst(
  items: readonly InboxConversationSummaryDto[],
): InboxConversationSummaryDto[] {
  return [...items].sort((a, b) => {
    const bTime = b.latestMessage?.sentAt ?? b.conversation.lastMessageAt;
    const aTime = a.latestMessage?.sentAt ?? a.conversation.lastMessageAt;
    const diff = Date.parse(bTime) - Date.parse(aTime);
    if (diff !== 0 && !Number.isNaN(diff)) return diff;
    return a.conversation.id.localeCompare(b.conversation.id);
  });
}

/** Lists all staff inbox conversations across pages via `GET /api/v1/conversations`. */
export async function fetchInboxConversations(
  fetchImpl: FetchFn = fetch,
): Promise<InboxConversationSummaryDto[]> {
  const items: InboxConversationSummaryDto[] = [];
  let page = 1;

  while (true) {
    const response = await fetchJson(
      `/api/v1/conversations?page=${page}&limit=${PAGE_LIMIT}`,
      undefined,
      fetchImpl,
    );
    if (!response.ok) {
      return throwApiError(response);
    }
    const payload: unknown = await response.json();
    const parsed = ListInboxConversationsResponseSchema.parse(payload);
    items.push(...parsed.items);

    if (parsed.pagination.totalPages === 0 || page >= parsed.pagination.totalPages) {
      break;
    }
    page += 1;
  }

  return sortInboxSummariesNewestFirst(items);
}

/**
 * One page of the chats that staff have taken over and where the client wrote last, newest first.
 * `pagination.total` counts all of them.
 */
export async function fetchChatsWaitingForStaff(
  limit: number,
  fetchImpl: FetchFn = fetch,
): Promise<ListInboxConversationsResponse> {
  const response = await fetchJson(
    `/api/v1/conversations?page=1&limit=${limit}&waitingForStaff=true`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  return ListInboxConversationsResponseSchema.parse(await response.json());
}

/** Fetches a conversation and its chronological messages for the staff Inbox. */
export async function fetchAdminConversationDetail(
  organisationId: string,
  conversationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<GetConversationDetailResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}?limit=${DETAIL_MESSAGES_LIMIT}`,
    undefined,
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return GetConversationDetailResponseSchema.parse(payload);
}

/** Sends a staff message in an open conversation held by the caller. */
export async function sendAdminStaffMessage(
  organisationId: string,
  conversationId: string,
  input: { text: string; staffUserId: string },
  fetchImpl: FetchFn = fetch,
): Promise<SendMessageResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const body = SendMessageRequestSchema.parse({
    text: input.text,
    author: 'staff',
    staffUserId: input.staffUserId,
  });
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

/** Transitions a conversation from `ai_handling` to `staff_handling` owned by the caller. */
export async function takeOverAdminConversation(
  organisationId: string,
  conversationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ConversationStateTransitionResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}/take-over`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ConversationStateTransitionResponseSchema.parse(payload);
}

/** Hands a `staff_handling` conversation back to `ai_handling`. */
export async function handBackAdminConversation(
  organisationId: string,
  conversationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<ConversationStateTransitionResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}/hand-back`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return ConversationStateTransitionResponseSchema.parse(payload);
}

/** Marks an open conversation as read for the signed-in staff user only. */
export async function markAdminConversationRead(
  organisationId: string,
  conversationId: string,
  fetchImpl: FetchFn = fetch,
): Promise<MarkConversationReadResponse> {
  const params = ConversationParamsSchema.parse({ id: organisationId, conversationId });
  const response = await fetchJson(
    `/api/v1/organisations/${params.id}/conversations/${params.conversationId}/read`,
    { method: 'POST' },
    fetchImpl,
  );
  if (!response.ok) {
    return throwApiError(response);
  }
  const payload: unknown = await response.json();
  return MarkConversationReadResponseSchema.parse(payload);
}
