import type { ConversationChannel, MessageAuthor } from '@alias/contracts';
import type { AuthenticatedIdentity } from '../../authn/index.js';

/**
 * Conversation states persisted in PostgreSQL (`waiting_for_staff` is excluded by design in PR 1).
 */
export type PersistedConversationState = 'ai_handling' | 'staff_handling';

export interface ConversationRecord {
  id: string;
  organisationId: string;
  channel: ConversationChannel;
  state: PersistedConversationState;
  handlerUserId: string | null;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateConversationRecordInput {
  channel: ConversationChannel;
  state: PersistedConversationState;
  handlerUserId: string | null;
  lastMessageAt?: Date;
}

export interface UpdateConversationHandlerStateInput {
  conversationId: string;
  state: PersistedConversationState;
  handlerUserId: string | null;
  expectedState?: PersistedConversationState;
}

export interface ListInboxConversationsOptions {
  channel?: ConversationChannel;
  state?: PersistedConversationState;
  /** Only chats that staff have taken over and where the client wrote last. */
  waitingForStaff?: boolean;
  page?: number;
  limit?: number;
}

export interface ConversationReadRecord {
  id: string;
  organisationId: string;
  conversationId: string;
  staffUserId: string;
  lastReadAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertConversationReadInput {
  conversationId: string;
  staffUserId: string;
  lastReadAt?: Date;
}

export interface MessageRecord {
  id: string;
  organisationId: string;
  conversationId: string;
  author: MessageAuthor;
  staffUserId: string | null;
  text: string;
  quickReplies: string[];
  sentAt: Date;
}

export interface CreateMessageRecordInput {
  conversationId: string;
  author: MessageAuthor;
  staffUserId?: string | null;
  text: string;
  quickReplies?: readonly string[];
  sentAt?: Date;
}

export interface ListMessagesOptions {
  limit?: number;
  before?: {
    sentAt: Date;
    id: string;
  };
}

export interface StartClientConversationInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  channel: ConversationChannel;
  requestId: string | null;
}

export interface SendMessageUseCaseInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  conversationId: string;
  text: string;
  author?: MessageAuthor;
  staffUserId?: string | null;
  requestId: string | null;
}

export interface TakeOverConversationInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  conversationId: string;
  requestId: string | null;
}

export interface HandBackConversationInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  conversationId: string;
  requestId: string | null;
}

export interface MarkConversationReadInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  conversationId: string;
  requestId: string | null;
}

export interface ListOrganisationConversationsInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
}

export interface GetConversationDetailInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  conversationId: string;
  limit?: number;
  before?: {
    sentAt: Date;
    id: string;
  };
}

export interface ListInboxConversationsInput {
  actor: AuthenticatedIdentity;
  channel?: ConversationChannel;
  state?: PersistedConversationState;
  unreadOnly?: boolean;
  waitingForStaff?: boolean;
  page: number;
  limit: number;
}
