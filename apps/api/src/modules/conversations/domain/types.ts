import type { ConversationChannel, MessageAuthor } from '@alias/contracts';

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
