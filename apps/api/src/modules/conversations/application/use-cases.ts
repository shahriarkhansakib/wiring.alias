import type {
  ConversationDto,
  ConversationReadDto,
  ConversationStateTransitionResponse,
  GetConversationDetailResponse,
  InboxConversationSummaryDto,
  ListConversationMessagesResponse,
  ListInboxConversationsResponse,
  ListOrganisationConversationsResponse,
  MarkConversationReadResponse,
  MessageDto,
  SendMessageResponse,
  StartConversationResponse,
} from '@alias/contracts';
import { databaseErrorCode } from '../../../db/connection-error.js';
import {
  type AuditLogPort,
  AuditRejectedError,
  runWithRejectionAudit,
} from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type {
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationScope,
} from '../../authz/index.js';
import { buildWelcomeGreetingText, CANNED_AI_REPLY_TEXT } from '../domain/ai-reply.js';
import type {
  ConversationReadRepositoryPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
} from '../domain/ports.js';
import type {
  ConversationReadRecord,
  ConversationRecord,
  GetConversationDetailInput,
  HandBackConversationInput,
  ListInboxConversationsInput,
  ListOrganisationConversationsInput,
  MarkConversationReadInput,
  MessageRecord,
  SendMessageUseCaseInput,
  StartClientConversationInput,
  TakeOverConversationInput,
} from '../domain/types.js';

function actorTypeForScope(accessRole: OrganisationAccessRole): 'admin' | 'user' {
  return accessRole === 'platform_staff' ? 'admin' : 'user';
}

function toConversationDto(record: ConversationRecord): ConversationDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    channel: record.channel,
    state: record.state,
    handlerUserId: record.handlerUserId,
    lastMessageAt: record.lastMessageAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toMessageDto(record: MessageRecord): MessageDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    conversationId: record.conversationId,
    author: record.author,
    staffUserId: record.staffUserId,
    text: record.text,
    quickReplies: [...record.quickReplies],
    sentAt: record.sentAt.toISOString(),
  };
}

function toConversationReadDto(record: ConversationReadRecord): ConversationReadDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    conversationId: record.conversationId,
    staffUserId: record.staffUserId,
    lastReadAt: record.lastReadAt.toISOString(),
  };
}

export interface ConversationsUseCases {
  startClientConversation(input: StartClientConversationInput): Promise<StartConversationResponse>;
  sendMessage(input: SendMessageUseCaseInput): Promise<SendMessageResponse>;
  takeOverConversation(
    input: TakeOverConversationInput,
  ): Promise<ConversationStateTransitionResponse>;
  handBackConversation(
    input: HandBackConversationInput,
  ): Promise<ConversationStateTransitionResponse>;
  markConversationRead(input: MarkConversationReadInput): Promise<MarkConversationReadResponse>;
  listOrganisationConversations(
    input: ListOrganisationConversationsInput,
  ): Promise<ListOrganisationConversationsResponse>;
  getConversationDetail(input: GetConversationDetailInput): Promise<GetConversationDetailResponse>;
  listConversationMessages(
    input: GetConversationDetailInput,
  ): Promise<ListConversationMessagesResponse>;
  listInboxConversations(
    input: ListInboxConversationsInput,
  ): Promise<ListInboxConversationsResponse>;
}

export function createConversationsUseCases(deps: {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  conversationRepository: ConversationRepositoryPort;
  conversationReadRepository: ConversationReadRepositoryPort;
  messageRepository: MessageRepositoryPort;
  auditLog: AuditLogPort;
  findOrganisationByScope?: (
    scope: OrganisationScope,
    tx?: TransactionContext,
  ) => Promise<{ name: string } | null>;
}): ConversationsUseCases {
  return {
    async startClientConversation(
      input: StartClientConversationInput,
    ): Promise<StartConversationResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:conversations:write',
            tx,
          );

          const existing = await deps.conversationRepository.findByChannel(
            scope,
            input.channel,
            tx,
          );
          if (existing) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType: actorTypeForScope(scope.accessRole),
                action: 'conversations.start.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  channel: input.channel,
                  reason: 'CONVERSATION_EXISTS',
                },
              },
              new ConflictError(`This organisation already has a ${input.channel} conversation.`),
            );
          }

          const organisation = deps.findOrganisationByScope
            ? await deps.findOrganisationByScope(scope, tx)
            : null;

          let created: ConversationRecord;
          try {
            created = await deps.conversationRepository.create(
              scope,
              {
                channel: input.channel,
                state: 'ai_handling',
                handlerUserId: null,
              },
              tx,
            );
          } catch (error) {
            if (databaseErrorCode(error) === '23505') {
              throw new ConflictError(
                `This organisation already has a ${input.channel} conversation.`,
              );
            }
            throw error;
          }

          const greeting = await deps.messageRepository.append(
            scope,
            {
              conversationId: created.id,
              author: 'ai',
              staffUserId: null,
              text: buildWelcomeGreetingText(organisation?.name),
              quickReplies: [],
            },
            tx,
          );

          const refreshed =
            (await deps.conversationRepository.findById(scope, created.id, tx)) ?? created;

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType: actorTypeForScope(scope.accessRole),
              action: 'conversations.started',
              outcome: 'success',
              targetType: 'conversation',
              targetId: created.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                channel: created.channel,
              },
            },
            tx,
          );

          return {
            conversation: toConversationDto(refreshed),
            messages: [toMessageDto(greeting)],
          };
        }),
      );
    },

    async sendMessage(input: SendMessageUseCaseInput): Promise<SendMessageResponse> {
      const trimmedText = input.text.trim();
      if (trimmedText.length === 0) {
        throw new ValidationError('Message text must not be empty');
      }

      if (input.author === 'ai' || input.author === 'system') {
        throw new ValidationError('Callers cannot author ai or system messages directly');
      }

      if (input.author === 'staff' && input.staffUserId === null) {
        throw new ValidationError('staffUserId is required when author is staff');
      }

      if (input.author === 'client' && input.staffUserId != null) {
        throw new ValidationError('staffUserId must be null for client messages');
      }

      if (input.author === undefined && input.staffUserId != null) {
        throw new ValidationError('author must be staff when staffUserId is supplied');
      }

      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:conversations:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          const conversation = await deps.conversationRepository.findByIdForUpdate(
            scope,
            input.conversationId,
            tx,
          );
          if (!conversation) {
            throw new NotFoundError('Conversation not found');
          }

          if (scope.accessRole !== 'platform_staff') {
            if (input.author === 'staff') {
              throw new AuditRejectedError(
                {
                  actorUserId: input.actor.userId,
                  actorType,
                  action: 'conversations.message.rejected',
                  outcome: 'rejected',
                  targetType: 'conversation',
                  targetId: conversation.id,
                  requestId: input.requestId,
                  metadata: {
                    organisationId: scope.organisationId,
                    reason: 'FORBIDDEN_AUTHOR',
                  },
                },
                new ForbiddenError('Only Alias staff may send staff messages'),
              );
            }

            const sentAt = new Date();
            if (conversation.state === 'ai_handling') {
              const aiSentAt = new Date(sentAt.getTime() + 1);
              const inserted = await deps.messageRepository.appendMany(
                scope,
                conversation.id,
                [
                  {
                    author: 'client',
                    staffUserId: null,
                    text: trimmedText,
                    quickReplies: [],
                    sentAt,
                  },
                  {
                    author: 'ai',
                    staffUserId: null,
                    text: CANNED_AI_REPLY_TEXT,
                    quickReplies: [],
                    sentAt: aiSentAt,
                  },
                ],
                tx,
              );

              const [clientMsg, aiMsg] = inserted;
              if (!clientMsg || !aiMsg) {
                throw new Error('Failed to append client and AI messages');
              }

              const refreshed =
                (await deps.conversationRepository.findById(scope, conversation.id, tx)) ??
                conversation;

              await deps.auditLog.append(
                {
                  actorUserId: input.actor.userId,
                  actorType,
                  action: 'conversations.message_sent',
                  outcome: 'success',
                  targetType: 'conversation',
                  targetId: conversation.id,
                  requestId: input.requestId,
                  metadata: {
                    organisationId: scope.organisationId,
                    messageId: clientMsg.id,
                    author: clientMsg.author,
                    aiReplyId: aiMsg.id,
                  },
                },
                tx,
              );

              return {
                conversation: toConversationDto(refreshed),
                message: toMessageDto(clientMsg),
                aiReply: toMessageDto(aiMsg),
              };
            }

            const clientMsg = await deps.messageRepository.append(
              scope,
              {
                conversationId: conversation.id,
                author: 'client',
                staffUserId: null,
                text: trimmedText,
                quickReplies: [],
                sentAt,
              },
              tx,
            );

            const refreshed =
              (await deps.conversationRepository.findById(scope, conversation.id, tx)) ??
              conversation;

            await deps.auditLog.append(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.message_sent',
                outcome: 'success',
                targetType: 'conversation',
                targetId: conversation.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  messageId: clientMsg.id,
                  author: clientMsg.author,
                },
              },
              tx,
            );

            return {
              conversation: toConversationDto(refreshed),
              message: toMessageDto(clientMsg),
              aiReply: null,
            };
          }

          // Platform staff path: must send as staff with own userId and be the current handler.
          if (input.author === 'client') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.message.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: conversation.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_CANNOT_SPOOF_CLIENT',
                },
              },
              new ForbiddenError('Staff members cannot send messages authored as client'),
            );
          }

          if (input.staffUserId && input.staffUserId !== input.actor.userId) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.message.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: conversation.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_IMPERSONATION',
                },
              },
              new ForbiddenError('Staff members may only send messages as themselves'),
            );
          }

          if (
            conversation.state !== 'staff_handling' ||
            conversation.handlerUserId !== input.actor.userId
          ) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.message.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: conversation.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  state: conversation.state,
                  handlerUserId: conversation.handlerUserId,
                  reason: 'NOT_CURRENT_HANDLER',
                },
              },
              new ConflictError(
                'Take over the conversation before replying as staff: AI or another staff member is currently handling it.',
              ),
            );
          }

          const staffMsg = await deps.messageRepository.append(
            scope,
            {
              conversationId: conversation.id,
              author: 'staff',
              staffUserId: input.actor.userId,
              text: trimmedText,
              quickReplies: [],
            },
            tx,
          );

          const refreshed =
            (await deps.conversationRepository.findById(scope, conversation.id, tx)) ??
            conversation;

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'conversations.message_sent',
              outcome: 'success',
              targetType: 'conversation',
              targetId: conversation.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                messageId: staffMsg.id,
                author: staffMsg.author,
              },
            },
            tx,
          );

          return {
            conversation: toConversationDto(refreshed),
            message: toMessageDto(staffMsg),
            aiReply: null,
          };
        }),
      );
    },

    async takeOverConversation(
      input: TakeOverConversationInput,
    ): Promise<ConversationStateTransitionResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:conversations:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.take_over.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: input.conversationId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_ONLY',
                },
              },
              new ForbiddenError('Only Alias staff may take over a conversation'),
            );
          }

          const conversation = await deps.conversationRepository.findByIdForUpdate(
            scope,
            input.conversationId,
            tx,
          );
          if (!conversation) {
            throw new NotFoundError('Conversation not found');
          }

          if (conversation.state === 'staff_handling') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.take_over.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: conversation.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  handlerUserId: conversation.handlerUserId,
                  reason: 'ALREADY_STAFF_HANDLING',
                },
              },
              new ConflictError('A staff member is already answering this conversation.'),
            );
          }

          const transitioned = await deps.conversationRepository.updateHandlerState(
            scope,
            {
              conversationId: conversation.id,
              state: 'staff_handling',
              handlerUserId: input.actor.userId,
              expectedState: 'ai_handling',
            },
            tx,
          );
          if (!transitioned) {
            throw new ConflictError('A staff member is already answering this conversation.');
          }

          const systemMessage = await deps.messageRepository.append(
            scope,
            {
              conversationId: conversation.id,
              author: 'system',
              staffUserId: null,
              text: `${input.actor.name} from Alias took over the conversation`,
              quickReplies: [],
            },
            tx,
          );

          const refreshed =
            (await deps.conversationRepository.findById(scope, conversation.id, tx)) ??
            transitioned;

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'conversations.taken_over',
              outcome: 'success',
              targetType: 'conversation',
              targetId: conversation.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                handlerUserId: input.actor.userId,
              },
            },
            tx,
          );

          return {
            conversation: toConversationDto(refreshed),
            systemMessage: toMessageDto(systemMessage),
          };
        }),
      );
    },

    async handBackConversation(
      input: HandBackConversationInput,
    ): Promise<ConversationStateTransitionResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:conversations:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.hand_back.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: input.conversationId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_ONLY',
                },
              },
              new ForbiddenError('Only Alias staff may hand back a conversation'),
            );
          }

          const conversation = await deps.conversationRepository.findByIdForUpdate(
            scope,
            input.conversationId,
            tx,
          );
          if (!conversation) {
            throw new NotFoundError('Conversation not found');
          }

          if (conversation.state !== 'staff_handling') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.hand_back.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: conversation.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  state: conversation.state,
                  reason: 'NOT_STAFF_HANDLING',
                },
              },
              new ConflictError(
                'Only a conversation a staff member took over can be handed back to the AI.',
              ),
            );
          }

          const transitioned = await deps.conversationRepository.updateHandlerState(
            scope,
            {
              conversationId: conversation.id,
              state: 'ai_handling',
              handlerUserId: null,
              expectedState: 'staff_handling',
            },
            tx,
          );
          if (!transitioned) {
            throw new ConflictError(
              'Only a conversation a staff member took over can be handed back to the AI.',
            );
          }

          const systemMessage = await deps.messageRepository.append(
            scope,
            {
              conversationId: conversation.id,
              author: 'system',
              staffUserId: null,
              text: `${input.actor.name} handed the conversation back to the AI`,
              quickReplies: [],
            },
            tx,
          );

          const refreshed =
            (await deps.conversationRepository.findById(scope, conversation.id, tx)) ??
            transitioned;

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'conversations.handed_back',
              outcome: 'success',
              targetType: 'conversation',
              targetId: conversation.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                previousHandlerUserId: conversation.handlerUserId,
              },
            },
            tx,
          );

          return {
            conversation: toConversationDto(refreshed),
            systemMessage: toMessageDto(systemMessage),
          };
        }),
      );
    },

    async markConversationRead(
      input: MarkConversationReadInput,
    ): Promise<MarkConversationReadResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:conversations:read',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'conversations.mark_read.rejected',
                outcome: 'rejected',
                targetType: 'conversation',
                targetId: input.conversationId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_ONLY',
                },
              },
              new ForbiddenError('Only Alias staff may mark conversations as read'),
            );
          }

          const read = await deps.conversationReadRepository.upsert(
            scope,
            {
              conversationId: input.conversationId,
              staffUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'conversations.marked_read',
              outcome: 'success',
              targetType: 'conversation',
              targetId: input.conversationId,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                readId: read.id,
                lastReadAt: read.lastReadAt.toISOString(),
              },
            },
            tx,
          );

          return {
            read: toConversationReadDto(read),
          };
        }),
      );
    },

    async listOrganisationConversations(
      input: ListOrganisationConversationsInput,
    ): Promise<ListOrganisationConversationsResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:conversations:read',
      );
      const items = await deps.conversationRepository.listByOrganisation(scope);
      return {
        items: items.map(toConversationDto),
      };
    },

    async getConversationDetail(
      input: GetConversationDetailInput,
    ): Promise<GetConversationDetailResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:conversations:read',
      );

      const conversation = await deps.conversationRepository.findById(scope, input.conversationId);
      if (!conversation) {
        throw new NotFoundError('Conversation not found');
      }

      const messages = await deps.messageRepository.listByConversation(scope, conversation.id, {
        limit: input.limit,
        before: input.before,
      });

      return {
        conversation: toConversationDto(conversation),
        messages: messages.map(toMessageDto),
      };
    },

    async listConversationMessages(
      input: GetConversationDetailInput,
    ): Promise<ListConversationMessagesResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:conversations:read',
      );

      const conversation = await deps.conversationRepository.findById(scope, input.conversationId);
      if (!conversation) {
        throw new NotFoundError('Conversation not found');
      }

      const messages = await deps.messageRepository.listByConversation(scope, conversation.id, {
        limit: input.limit,
        before: input.before,
      });

      return {
        items: messages.map(toMessageDto),
      };
    },

    async listInboxConversations(
      input: ListInboxConversationsInput,
    ): Promise<ListInboxConversationsResponse> {
      const accessContext = await deps.authorizationEngine.resolveAccessContext(input.actor);
      if (accessContext.principalType !== 'admin') {
        throw new ForbiddenError('Only Alias staff may access the staff inbox');
      }

      const accessibleOrgIds = await deps.authorizationEngine.findAccessibleOrganisationIds(
        input.actor,
      );
      if (accessibleOrgIds.length === 0) {
        return {
          items: [],
          pagination: { page: input.page, limit: input.limit, total: 0, totalPages: 0 },
        };
      }

      const { items: allMatching } = await deps.conversationRepository.listByOrganisationIds(
        accessibleOrgIds,
        {
          channel: input.channel,
          state: input.state,
          waitingForStaff: input.waitingForStaff,
        },
      );

      if (allMatching.length === 0) {
        return {
          items: [],
          pagination: { page: input.page, limit: input.limit, total: 0, totalPages: 0 },
        };
      }

      const conversationIds = allMatching.map((c) => c.id);
      const [latestMessages, latestClientMessages, staffReads] = await Promise.all([
        deps.messageRepository.listLatestForOrganisations(accessibleOrgIds, conversationIds),
        deps.messageRepository.listLatestByAuthorForOrganisations(
          accessibleOrgIds,
          conversationIds,
          'client',
        ),
        deps.conversationReadRepository.listForStaffInOrganisations(
          input.actor.userId,
          accessibleOrgIds,
        ),
      ]);

      const latestByConv = new Map(latestMessages.map((m) => [m.conversationId, m]));
      const latestClientByConv = new Map(latestClientMessages.map((m) => [m.conversationId, m]));
      const readByConv = new Map(staffReads.map((r) => [r.conversationId, r]));

      const summaries: InboxConversationSummaryDto[] = [];
      for (const conversation of allMatching) {
        const latestMessage = latestByConv.get(conversation.id) ?? null;
        const latestClient = latestClientByConv.get(conversation.id) ?? null;
        const read = readByConv.get(conversation.id) ?? null;
        const unread =
          latestClient !== null &&
          (!read || latestClient.sentAt.getTime() > read.lastReadAt.getTime());

        if (input.unreadOnly && !unread) {
          continue;
        }

        summaries.push({
          conversation: toConversationDto(conversation),
          latestMessage: latestMessage ? toMessageDto(latestMessage) : null,
          unread,
        });
      }

      const total = summaries.length;
      const totalPages = total === 0 ? 0 : Math.ceil(total / input.limit);
      const offset = (input.page - 1) * input.limit;
      const pageItems = summaries.slice(offset, offset + input.limit);

      return {
        items: pageItems,
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages,
        },
      };
    },
  };
}
