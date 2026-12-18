import {
  ApiErrorEnvelopeSchema,
  CreateOrganisationRequestSchema,
  CreateOrganisationResponseSchema,
  GetOrganisationResponseSchema,
  ListOrganisationsQuerySchema,
  ListOrganisationsResponseSchema,
  OrganisationIdParamsSchema,
  RenameOrganisationRequestSchema,
  RenameOrganisationResponseSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { TenancyUseCases } from '../application/organisations.js';

const createOrganisationRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations',
  tags: ['Organisations'],
  summary: 'Create a new client organisation with the caller as owner',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: CreateOrganisationRequestSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Organisation created',
      content: {
        'application/json': {
          schema: CreateOrganisationResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid request payload',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    401: {
      description: 'Authentication required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    409: {
      description: 'Maximum organisation limit reached for user',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    429: {
      description: 'Too many organisation creation attempts',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const listOrganisationsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations',
  tags: ['Organisations'],
  summary: 'List organisations accessible to the caller (all for admins, member orgs for clients)',
  request: {
    query: ListOrganisationsQuerySchema,
  },
  responses: {
    200: {
      description: 'Paginated list of accessible organisations',
      content: {
        'application/json': {
          schema: ListOrganisationsResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid pagination query',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    401: {
      description: 'Authentication required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const getOrganisationRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}',
  tags: ['Organisations'],
  summary: 'Get a single organisation by ID',
  request: {
    params: OrganisationIdParamsSchema,
  },
  responses: {
    200: {
      description: 'Organisation details',
      content: {
        'application/json': {
          schema: GetOrganisationResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid organisation ID',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    401: {
      description: 'Authentication required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    404: {
      description: 'Organisation not found',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const renameOrganisationRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}',
  tags: ['Organisations'],
  summary: 'Rename an organisation (owner or platform staff)',
  request: {
    params: OrganisationIdParamsSchema,
    body: {
      required: true,
      content: {
        'application/json': {
          schema: RenameOrganisationRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Updated organisation',
      content: {
        'application/json': {
          schema: RenameOrganisationResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid organisation ID or request payload',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    401: {
      description: 'Authentication required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    403: {
      description: 'Only an organisation owner or platform administrator can rename',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    404: {
      description: 'Organisation not found',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

export function createTenancyRouter(
  deps: {
    requireAuth: MiddlewareHandler<AppEnv>;
  } & TenancyUseCases,
) {
  const router = createOpenAPIApp();

  router.use('/api/v1/organisations', deps.requireAuth);
  router.use('/api/v1/organisations/*', deps.requireAuth);

  router.openapi(createOrganisationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const body = c.req.valid('json');
    const result = await deps.createOrganisation({
      identity: auth,
      name: body.name,
      requestId: c.get('requestId'),
    });

    return c.json(result, 201);
  });

  router.openapi(listOrganisationsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const query = c.req.valid('query');
    const result = await deps.listOrganisations({
      identity: auth,
      page: query.page,
      limit: query.limit,
    });

    return c.json(result, 200);
  });

  router.openapi(getOrganisationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const result = await deps.getOrganisation({
      identity: auth,
      organisationId: params.id,
    });

    return c.json(result, 200);
  });

  router.openapi(renameOrganisationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.renameOrganisation({
      identity: auth,
      organisationId: params.id,
      name: body.name,
      requestId: c.get('requestId'),
    });

    return c.json(result, 200);
  });

  return router;
}
