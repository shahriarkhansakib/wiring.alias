import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  ConversationReadRepositoryPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
} from './domain/ports.js';
import {
  createDrizzleConversationReadRepository,
  createDrizzleConversationRepository,
  createDrizzleMessageRepository,
} from './infrastructure/conversation-repository.js';

export type {
  ConversationReadRepositoryPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
} from './domain/ports.js';
export type {
  ConversationReadRecord,
  ConversationRecord,
  CreateConversationRecordInput,
  CreateMessageRecordInput,
  ListInboxConversationsOptions,
  ListMessagesOptions,
  MessageRecord,
  PersistedConversationState,
  UpdateConversationHandlerStateInput,
  UpsertConversationReadInput,
} from './domain/types.js';

export interface ConversationsInfrastructure {
  conversationRepository: ConversationRepositoryPort;
  conversationReadRepository: ConversationReadRepositoryPort;
  messageRepository: MessageRepositoryPort;
}

export function createConversationsInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): ConversationsInfrastructure {
  return {
    conversationRepository: createDrizzleConversationRepository(db),
    conversationReadRepository: createDrizzleConversationReadRepository(db),
    messageRepository: createDrizzleMessageRepository(db),
  };
}
