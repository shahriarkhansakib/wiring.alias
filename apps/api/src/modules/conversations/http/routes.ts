import {
  ApiErrorEnvelopeSchema,
  ConversationOrganisationParamsSchema,
  ConversationParamsSchema,
  ConversationStateTransitionResponseSchema,
  GetConversationDetailResponseSchema,
  ListConversationMessagesResponseSchema,
  ListInboxConversationsQuerySchema,
  ListInboxConversationsResponseSchema,
  ListMessagesQuerySchema,
  ListOrganisationConversationsResponseSchema,
  MarkConversationReadResponseSchema,
  SendMessageRequestSchema,
  SendMessageResponseSchema,
  StartConversationRequestSchema,
  StartConversationResponseSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { ConversationsUseCases } from '../application/use-cases.js';

function commonErrorResponses(includeForbidden = false, includeConflict = false) {
  return {
    400: {
      description: 'Invalid request payload, query, or identifier',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    ...(includeForbidden
      ? {
          403: {
            description: 'Forbidden for caller role',
            content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
          },
        }
      : {}),
    404: {
      description: 'Organisation or conversation not found',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    ...(includeConflict
      ? {
          409: {
            description: 'Invalid conversation state transition or duplicate channel conversation',
            content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
          },
        }
      : {}),
  } as const;
}

const listInboxConversationsRoute = createRoute({
  method: 'get',
  path: '/api/v1/conversations',
  tags: ['Conversations'],
  summary: 'List inbox conversations across accessible organisations (staff only)',
  request: {
    query: ListInboxConversationsQuerySchema,
  },
  responses: {
    200: {
      description: 'Paginated inbox conversation summaries',
      content: { 'application/json': { schema: ListInboxConversationsResponseSchema } },
    },
    400: {
      description: 'Invalid query parameters',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    403: {
      description: 'Staff access required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  },
});

const startClientConversationRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/conversations',
  tags: ['Conversations'],
  summary: 'Start a conversation for an organisation on a channel',
  request: {
    params: ConversationOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: StartConversationRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Conversation created with initial AI greeting',
      content: { 'application/json': { schema: StartConversationResponseSchema } },
    },
    ...commonErrorResponses(false, true),
  },
});

const listOrganisationConversationsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/conversations',
  tags: ['Conversations'],
  summary: 'List conversations for an organisation',
  request: {
    params: ConversationOrganisationParamsSchema,
  },
  responses: {
    200: {
      description: 'Organisation conversations sorted newest first',
      content: {
        'application/json': { schema: ListOrganisationConversationsResponseSchema },
      },
    },
    ...commonErrorResponses(false, false),
  },
});

const getConversationDetailRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/conversations/{conversationId}',
  tags: ['Conversations'],
  summary: 'Get a conversation and its messages',
  request: {
    params: ConversationParamsSchema,
    query: ListMessagesQuerySchema,
  },
  responses: {
    200: {
      description: 'Conversation details and messages',
      content: { 'application/json': { schema: GetConversationDetailResponseSchema } },
    },
    ...commonErrorResponses(false, false),
  },
});

const listConversationMessagesRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/conversations/{conversationId}/messages',
  tags: ['Conversations'],
  summary: 'List messages in a conversation',
  request: {
    params: ConversationParamsSchema,
    query: ListMessagesQuerySchema,
  },
  responses: {
    200: {
      description: 'Chronological list of messages in the conversation',
      content: { 'application/json': { schema: ListConversationMessagesResponseSchema } },
    },
    ...commonErrorResponses(false, false),
  },
});

const sendMessageRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/conversations/{conversationId}/messages',
  tags: ['Conversations'],
  summary: 'Send a message in a conversation',
  request: {
    params: ConversationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: SendMessageRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Message saved (and deterministic AI reply when ai_handling)',
      content: { 'application/json': { schema: SendMessageResponseSchema } },
    },
    ...commonErrorResponses(true, true),
  },
});

const takeOverConversationRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/conversations/{conversationId}/take-over',
  tags: ['Conversations'],
  summary: 'Take over a conversation from the AI (staff only)',
  request: {
    params: ConversationParamsSchema,
  },
  responses: {
    200: {
      description: 'Conversation transitioned to staff_handling',
      content: {
        'application/json': { schema: ConversationStateTransitionResponseSchema },
      },
    },
    ...commonErrorResponses(true, true),
  },
});

const handBackConversationRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/conversations/{conversationId}/hand-back',
  tags: ['Conversations'],
  summary: 'Hand a staff-handled conversation back to the AI (staff only)',
  request: {
    params: ConversationParamsSchema,
  },
  responses: {
    200: {
      description: 'Conversation transitioned to ai_handling',
      content: {
        'application/json': { schema: ConversationStateTransitionResponseSchema },
      },
    },
    ...commonErrorResponses(true, true),
  },
});

const markConversationReadRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/conversations/{conversationId}/read',
  tags: ['Conversations'],
  summary: 'Mark a conversation as read for the signed-in staff member (staff only)',
  request: {
    params: ConversationParamsSchema,
  },
  responses: {
    200: {
      description: 'Per-staff read receipt updated',
      content: { 'application/json': { schema: MarkConversationReadResponseSchema } },
    },
    ...commonErrorResponses(true, false),
  },
});

function parseBeforeCursor(beforeSentAt?: string, beforeId?: string) {
  if (!beforeSentAt || !beforeId) {
    return undefined;
  }
  return {
    sentAt: new Date(beforeSentAt),
    id: beforeId,
  };
}

export function createConversationsRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  conversations: ConversationsUseCases;
}) {
  const router = createOpenAPIApp();

  router.use('/api/v1/conversations', deps.requireAuth);
  router.use('/api/v1/organisations/:id/conversations', deps.requireAuth);
  router.use('/api/v1/organisations/:id/conversations/*', deps.requireAuth);

  router.openapi(listInboxConversationsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const query = c.req.valid('query');
    const result = await deps.conversations.listInboxConversations({
      actor: auth,
      channel: query.channel,
      state: query.state,
      unreadOnly: query.unreadOnly,
      waitingForStaff: query.waitingForStaff,
      page: query.page,
      limit: query.limit,
    });
    return c.json(result, 200);
  });

  router.openapi(startClientConversationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.conversations.startClientConversation({
      actor: auth,
      organisationId: params.id,
      channel: body.channel,
      requestId: c.get('requestId'),
    });
    return c.json(result, 201);
  });

  router.openapi(listOrganisationConversationsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.conversations.listOrganisationConversations({
      actor: auth,
      organisationId: params.id,
    });
    return c.json(result, 200);
  });

  router.openapi(getConversationDetailRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await deps.conversations.getConversationDetail({
      actor: auth,
      organisationId: params.id,
      conversationId: params.conversationId,
      limit: query.limit,
      before: parseBeforeCursor(query.beforeSentAt, query.beforeId),
    });
    return c.json(result, 200);
  });

  router.openapi(listConversationMessagesRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await deps.conversations.listConversationMessages({
      actor: auth,
      organisationId: params.id,
      conversationId: params.conversationId,
      limit: query.limit,
      before: parseBeforeCursor(query.beforeSentAt, query.beforeId),
    });
    return c.json(result, 200);
  });

  router.openapi(sendMessageRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.conversations.sendMessage({
      actor: auth,
      organisationId: params.id,
      conversationId: params.conversationId,
      text: body.text,
      author: body.author,
      staffUserId: body.staffUserId,
      requestId: c.get('requestId'),
    });
    return c.json(result, 201);
  });

  router.openapi(takeOverConversationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.conversations.takeOverConversation({
      actor: auth,
      organisationId: params.id,
      conversationId: params.conversationId,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  router.openapi(handBackConversationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.conversations.handBackConversation({
      actor: auth,
      organisationId: params.id,
      conversationId: params.conversationId,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  router.openapi(markConversationReadRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.conversations.markConversationRead({
      actor: auth,
      organisationId: params.id,
      conversationId: params.conversationId,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  return router;
}
