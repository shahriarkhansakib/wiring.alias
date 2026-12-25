import { z } from 'zod';
import { ConversationChannelSchema } from './conversation.js';
import { IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';
import { MessageAuthorSchema } from './message-author.js';
import {
  BooleanQueryParamSchema,
  createPaginatedResponseSchema,
  PaginationQuerySchema,
} from './pagination.js';

export const MESSAGE_TEXT_MAX_LENGTH = 4000;

export const PersistedConversationStateSchema = z.enum(['ai_handling', 'staff_handling']);
export type PersistedConversationState = z.infer<typeof PersistedConversationStateSchema>;

export const ConversationDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  channel: ConversationChannelSchema,
  state: PersistedConversationStateSchema,
  handlerUserId: z.uuid().nullable(),
  lastMessageAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ConversationDto = z.infer<typeof ConversationDtoSchema>;

export const MessageDtoSchema = z
  .object({
    id: z.uuid(),
    organisationId: z.uuid(),
    conversationId: z.uuid(),
    author: MessageAuthorSchema,
    staffUserId: z.uuid().nullable(),
    text: NonBlankTextSchema,
    quickReplies: z.array(NonBlankTextSchema),
    sentAt: IsoDateTimeSchema,
  })
  .refine((message) => (message.author === 'staff') === (message.staffUserId !== null), {
    message: 'staffUserId is required for a staff message and must be null for any other author',
    path: ['staffUserId'],
  });
export type MessageDto = z.infer<typeof MessageDtoSchema>;

export const ConversationReadDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  conversationId: z.uuid(),
  staffUserId: z.uuid(),
  lastReadAt: IsoDateTimeSchema,
});
export type ConversationReadDto = z.infer<typeof ConversationReadDtoSchema>;

export const InboxConversationSummaryDtoSchema = z.object({
  conversation: ConversationDtoSchema,
  latestMessage: MessageDtoSchema.nullable(),
  unread: z.boolean(),
});
export type InboxConversationSummaryDto = z.infer<typeof InboxConversationSummaryDtoSchema>;

export const ConversationOrganisationParamsSchema = z.object({
  id: z.uuid(),
});
export type ConversationOrganisationParams = z.infer<typeof ConversationOrganisationParamsSchema>;

export const ConversationParamsSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
});
export type ConversationParams = z.infer<typeof ConversationParamsSchema>;

export const StartConversationRequestSchema = z.object({
  channel: ConversationChannelSchema.default('website'),
});
export type StartConversationRequest = z.infer<typeof StartConversationRequestSchema>;

export const SendMessageRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(MESSAGE_TEXT_MAX_LENGTH),
    author: MessageAuthorSchema.optional(),
    staffUserId: z.uuid().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.author === 'staff' && data.staffUserId === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['staffUserId'],
        message: 'staffUserId must not be null when author is staff',
      });
    }
    if (data.author !== undefined && data.author !== 'staff' && data.staffUserId != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['staffUserId'],
        message: 'staffUserId is only allowed when author is staff',
      });
    }
    if (data.author === undefined && data.staffUserId != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['staffUserId'],
        message: 'author must be specified as staff when staffUserId is provided',
      });
    }
  });
export type SendMessageRequest = z.infer<typeof SendMessageRequestSchema>;

export const ListInboxConversationsQuerySchema = PaginationQuerySchema.extend({
  channel: ConversationChannelSchema.optional(),
  state: PersistedConversationStateSchema.optional(),
  unreadOnly: BooleanQueryParamSchema.optional(),
  /** Only chats that staff have taken over and where the client wrote last. */
  waitingForStaff: BooleanQueryParamSchema.optional(),
});
export type ListInboxConversationsQuery = z.infer<typeof ListInboxConversationsQuerySchema>;

export const ListMessagesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    beforeSentAt: IsoDateTimeSchema.optional(),
    beforeId: z.uuid().optional(),
  })
  .refine((query) => (query.beforeSentAt !== undefined) === (query.beforeId !== undefined), {
    message: 'beforeSentAt and beforeId must be provided together',
    path: ['beforeId'],
  });
export type ListMessagesQuery = z.infer<typeof ListMessagesQuerySchema>;

export const StartConversationResponseSchema = z.object({
  conversation: ConversationDtoSchema,
  messages: z.array(MessageDtoSchema),
});
export type StartConversationResponse = z.infer<typeof StartConversationResponseSchema>;

export const GetConversationDetailResponseSchema = z.object({
  conversation: ConversationDtoSchema,
  messages: z.array(MessageDtoSchema),
});
export type GetConversationDetailResponse = z.infer<typeof GetConversationDetailResponseSchema>;

export const ListOrganisationConversationsResponseSchema = z.object({
  items: z.array(ConversationDtoSchema),
});
export type ListOrganisationConversationsResponse = z.infer<
  typeof ListOrganisationConversationsResponseSchema
>;

export const ListConversationMessagesResponseSchema = z.object({
  items: z.array(MessageDtoSchema),
});
export type ListConversationMessagesResponse = z.infer<
  typeof ListConversationMessagesResponseSchema
>;

export const ListInboxConversationsResponseSchema = createPaginatedResponseSchema(
  InboxConversationSummaryDtoSchema,
);
export type ListInboxConversationsResponse = z.infer<typeof ListInboxConversationsResponseSchema>;

export const SendMessageResponseSchema = z.object({
  conversation: ConversationDtoSchema,
  message: MessageDtoSchema,
  aiReply: MessageDtoSchema.nullable(),
});
export type SendMessageResponse = z.infer<typeof SendMessageResponseSchema>;

export const ConversationStateTransitionResponseSchema = z.object({
  conversation: ConversationDtoSchema,
  systemMessage: MessageDtoSchema,
});
export type ConversationStateTransitionResponse = z.infer<
  typeof ConversationStateTransitionResponseSchema
>;

export const MarkConversationReadResponseSchema = z.object({
  read: ConversationReadDtoSchema,
});
export type MarkConversationReadResponse = z.infer<typeof MarkConversationReadResponseSchema>;
