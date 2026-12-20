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

export type { ConversationsUseCases } from './application/use-cases.js';
export { createConversationsUseCases } from './application/use-cases.js';
export { buildWelcomeGreetingText, CANNED_AI_REPLY_TEXT } from './domain/ai-reply.js';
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
  GetConversationDetailInput,
  HandBackConversationInput,
  ListInboxConversationsInput,
  ListInboxConversationsOptions,
  ListMessagesOptions,
  ListOrganisationConversationsInput,
  MarkConversationReadInput,
  MessageRecord,
  PersistedConversationState,
  SendMessageUseCaseInput,
  StartClientConversationInput,
  TakeOverConversationInput,
  UpdateConversationHandlerStateInput,
  UpsertConversationReadInput,
} from './domain/types.js';
export { createConversationsRouter } from './http/routes.js';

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
