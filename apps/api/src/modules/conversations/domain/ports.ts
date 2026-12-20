import type { ConversationChannel, MessageAuthor } from '@alias/contracts';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  ConversationReadRecord,
  ConversationRecord,
  CreateConversationRecordInput,
  CreateMessageRecordInput,
  ListInboxConversationsOptions,
  ListMessagesOptions,
  MessageRecord,
  UpdateConversationHandlerStateInput,
  UpsertConversationReadInput,
} from './types.js';

export interface ConversationRepositoryPort {
  create(
    scope: OrganisationScope,
    input: CreateConversationRecordInput,
    tx?: TransactionContext,
  ): Promise<ConversationRecord>;

  findById(
    scope: OrganisationScope,
    conversationId: string,
    tx?: TransactionContext,
  ): Promise<ConversationRecord | null>;

  findByIdForUpdate(
    scope: OrganisationScope,
    conversationId: string,
    tx: TransactionContext,
  ): Promise<ConversationRecord | null>;

  findByChannel(
    scope: OrganisationScope,
    channel: ConversationChannel,
    tx?: TransactionContext,
  ): Promise<ConversationRecord | null>;

  listByOrganisation(
    scope: OrganisationScope,
    tx?: TransactionContext,
  ): Promise<ConversationRecord[]>;

  listByOrganisationIds(
    organisationIds: readonly string[],
    options?: ListInboxConversationsOptions,
    tx?: TransactionContext,
  ): Promise<{ items: ConversationRecord[]; total: number }>;

  updateHandlerState(
    scope: OrganisationScope,
    input: UpdateConversationHandlerStateInput,
    tx?: TransactionContext,
  ): Promise<ConversationRecord | null>;
}

export interface ConversationReadRepositoryPort {
  upsert(
    scope: OrganisationScope,
    input: UpsertConversationReadInput,
    tx?: TransactionContext,
  ): Promise<ConversationReadRecord>;

  findByConversationAndStaff(
    scope: OrganisationScope,
    conversationId: string,
    staffUserId: string,
    tx?: TransactionContext,
  ): Promise<ConversationReadRecord | null>;

  listByOrganisationAndStaff(
    scope: OrganisationScope,
    staffUserId: string,
    tx?: TransactionContext,
  ): Promise<ConversationReadRecord[]>;

  listForStaffInOrganisations(
    staffUserId: string,
    organisationIds: readonly string[],
    tx?: TransactionContext,
  ): Promise<ConversationReadRecord[]>;
}

export interface MessageRepositoryPort {
  append(
    scope: OrganisationScope,
    input: CreateMessageRecordInput,
    tx?: TransactionContext,
  ): Promise<MessageRecord>;

  appendMany(
    scope: OrganisationScope,
    conversationId: string,
    items: readonly Omit<CreateMessageRecordInput, 'conversationId'>[],
    tx?: TransactionContext,
  ): Promise<MessageRecord[]>;

  listByConversation(
    scope: OrganisationScope,
    conversationId: string,
    options?: ListMessagesOptions,
    tx?: TransactionContext,
  ): Promise<MessageRecord[]>;

  findLatestByConversation(
    scope: OrganisationScope,
    conversationId: string,
    tx?: TransactionContext,
  ): Promise<MessageRecord | null>;

  listLatestForOrganisations(
    organisationIds: readonly string[],
    conversationIds: readonly string[],
    tx?: TransactionContext,
  ): Promise<MessageRecord[]>;

  listLatestByAuthorForOrganisations(
    organisationIds: readonly string[],
    conversationIds: readonly string[],
    author: MessageAuthor,
    tx?: TransactionContext,
  ): Promise<MessageRecord[]>;
}
