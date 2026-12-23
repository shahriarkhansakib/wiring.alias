import {
  ApiErrorEnvelopeSchema,
  ClientFactsResponseSchema,
  CreateKnowledgeFactRequestSchema,
  DeleteKnowledgeFactResponseSchema,
  FactsOrganisationParamsSchema,
  KnowledgeFactParamsSchema,
  KnowledgeFactResponseSchema,
  ListKnowledgeFactsQuerySchema,
  ListKnowledgeFactsResponseSchema,
  UpdateClientFactsRequestSchema,
  UpdateKnowledgeFactRequestSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { FactsUseCases } from '../application/use-cases.js';

function commonErrorResponses(includeForbidden = false) {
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
            description: 'Forbidden for caller role or reserved source',
            content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
          },
        }
      : {}),
    404: {
      description: 'Organisation or fact not found',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  } as const;
}

const getClientFactsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/client-facts',
  tags: ['Client Facts'],
  summary: 'Get structured client facts for an organisation (staff only)',
  request: {
    params: FactsOrganisationParamsSchema,
  },
  responses: {
    200: {
      description: 'Structured 45-field client facts (empty defaults when not yet captured)',
      content: { 'application/json': { schema: ClientFactsResponseSchema } },
    },
    ...commonErrorResponses(true),
  },
});

const updateClientFactsRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}/client-facts',
  tags: ['Client Facts'],
  summary: 'Atomically update one or more client fact fields (staff only)',
  request: {
    params: FactsOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateClientFactsRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated client facts',
      content: { 'application/json': { schema: ClientFactsResponseSchema } },
    },
    ...commonErrorResponses(true),
  },
});

const listKnowledgeFactsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/knowledge-facts',
  tags: ['Knowledge Facts'],
  summary: 'List knowledge facts for an organisation (paginated, newest first)',
  request: {
    params: FactsOrganisationParamsSchema,
    query: ListKnowledgeFactsQuerySchema,
  },
  responses: {
    200: {
      description: 'Paginated knowledge facts',
      content: { 'application/json': { schema: ListKnowledgeFactsResponseSchema } },
    },
    ...commonErrorResponses(false),
  },
});

const getKnowledgeFactRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/knowledge-facts/{factId}',
  tags: ['Knowledge Facts'],
  summary: 'Get a single knowledge fact by ID',
  request: {
    params: KnowledgeFactParamsSchema,
  },
  responses: {
    200: {
      description: 'Knowledge fact details',
      content: { 'application/json': { schema: KnowledgeFactResponseSchema } },
    },
    ...commonErrorResponses(false),
  },
});

const addKnowledgeFactRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/knowledge-facts',
  tags: ['Knowledge Facts'],
  summary: 'Add a chat-sourced knowledge fact for an organisation',
  request: {
    params: FactsOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: CreateKnowledgeFactRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Knowledge fact created',
      content: { 'application/json': { schema: KnowledgeFactResponseSchema } },
    },
    ...commonErrorResponses(true),
  },
});

const updateKnowledgeFactRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}/knowledge-facts/{factId}',
  tags: ['Knowledge Facts'],
  summary: 'Update a knowledge fact statement',
  request: {
    params: KnowledgeFactParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateKnowledgeFactRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Knowledge fact updated',
      content: { 'application/json': { schema: KnowledgeFactResponseSchema } },
    },
    ...commonErrorResponses(false),
  },
});

const deleteKnowledgeFactRoute = createRoute({
  method: 'delete',
  path: '/api/v1/organisations/{id}/knowledge-facts/{factId}',
  tags: ['Knowledge Facts'],
  summary: 'Delete a knowledge fact',
  request: {
    params: KnowledgeFactParamsSchema,
  },
  responses: {
    200: {
      description: 'Knowledge fact deleted',
      content: { 'application/json': { schema: DeleteKnowledgeFactResponseSchema } },
    },
    ...commonErrorResponses(false),
  },
});

export function createFactsRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  facts: FactsUseCases;
}) {
  const router = createOpenAPIApp();

  router.use('/api/v1/organisations/:id/client-facts', deps.requireAuth);
  router.use('/api/v1/organisations/:id/knowledge-facts', deps.requireAuth);
  router.use('/api/v1/organisations/:id/knowledge-facts/:factId', deps.requireAuth);

  router.openapi(getClientFactsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.facts.getClientFacts({
      actor: auth,
      organisationId: params.id,
    });
    return c.json(result, 200);
  });

  router.openapi(updateClientFactsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.facts.updateClientFact({
      actor: auth,
      organisationId: params.id,
      patch: body,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  router.openapi(listKnowledgeFactsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await deps.facts.listKnowledgeFacts({
      actor: auth,
      organisationId: params.id,
      campaignId: query.campaignId,
      page: query.page,
      limit: query.limit,
    });
    return c.json(result, 200);
  });

  router.openapi(getKnowledgeFactRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.facts.getKnowledgeFact({
      actor: auth,
      organisationId: params.id,
      factId: params.factId,
    });
    return c.json(result, 200);
  });

  router.openapi(addKnowledgeFactRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.facts.addClientKnowledgeFact({
      actor: auth,
      organisationId: params.id,
      statement: body.statement,
      campaignId: body.campaignId,
      source: body.source,
      requestId: c.get('requestId'),
    });
    return c.json(result, 201);
  });

  router.openapi(updateKnowledgeFactRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.facts.updateKnowledgeFact({
      actor: auth,
      organisationId: params.id,
      factId: params.factId,
      statement: body.statement,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  router.openapi(deleteKnowledgeFactRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.facts.deleteKnowledgeFact({
      actor: auth,
      organisationId: params.id,
      factId: params.factId,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  return router;
}
