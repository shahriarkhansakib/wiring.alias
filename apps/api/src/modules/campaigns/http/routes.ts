import {
  ApiErrorEnvelopeSchema,
  CampaignOrganisationParamsSchema,
  CampaignParamsSchema,
  CampaignResponseSchema,
  CreateCampaignRequestSchema,
  ListCampaignsResponseSchema,
  PaginationQuerySchema,
  RenameCampaignRequestSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { CampaignsUseCases } from '../application/use-cases.js';

const createCampaignRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns',
  tags: ['Campaigns'],
  summary: 'Create a blank campaign for an organisation',
  request: {
    params: CampaignOrganisationParamsSchema,
    body: {
      required: true,
      content: {
        'application/json': {
          schema: CreateCampaignRequestSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Campaign created',
      content: {
        'application/json': {
          schema: CampaignResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid request payload or organisation id',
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
      description: 'Organisation not found or not accessible',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const listCampaignsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns',
  tags: ['Campaigns'],
  summary: 'List campaigns for an organisation (paginated, newest first)',
  request: {
    params: CampaignOrganisationParamsSchema,
    query: PaginationQuerySchema,
  },
  responses: {
    200: {
      description: 'Paginated campaigns list',
      content: {
        'application/json': {
          schema: ListCampaignsResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid query or organisation id',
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
      description: 'Organisation not found or not accessible',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const getCampaignRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}',
  tags: ['Campaigns'],
  summary: 'Get a single campaign for an organisation',
  request: {
    params: CampaignParamsSchema,
  },
  responses: {
    200: {
      description: 'Campaign details',
      content: {
        'application/json': {
          schema: CampaignResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid organisation or campaign id',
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
      description: 'Organisation or campaign not found',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const renameCampaignRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}',
  tags: ['Campaigns'],
  summary: 'Rename a campaign',
  request: {
    params: CampaignParamsSchema,
    body: {
      required: true,
      content: {
        'application/json': {
          schema: RenameCampaignRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Campaign renamed',
      content: {
        'application/json': {
          schema: CampaignResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid payload or identifier',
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
      description: 'Organisation or campaign not found',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

export function createCampaignsRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  campaigns: CampaignsUseCases;
}) {
  const router = createOpenAPIApp();

  router.use('/api/v1/organisations/:id/campaigns', deps.requireAuth);
  router.use('/api/v1/organisations/:id/campaigns/:campaignId', deps.requireAuth);

  router.openapi(createCampaignRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const campaign = await deps.campaigns.createCampaign({
      actor: auth,
      organisationId: params.id,
      name: body.name,
      requestId: c.get('requestId'),
    });

    return c.json({ campaign }, 201);
  });

  router.openapi(listCampaignsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await deps.campaigns.listCampaigns({
      actor: auth,
      organisationId: params.id,
      page: query.page,
      limit: query.limit,
    });

    return c.json(result, 200);
  });

  router.openapi(getCampaignRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const campaign = await deps.campaigns.getCampaign({
      actor: auth,
      organisationId: params.id,
      campaignId: params.campaignId,
    });

    return c.json({ campaign }, 200);
  });

  router.openapi(renameCampaignRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const params = c.req.valid('param');
    const body = c.req.valid('json');
    const campaign = await deps.campaigns.renameCampaign({
      actor: auth,
      organisationId: params.id,
      campaignId: params.campaignId,
      name: body.name,
      requestId: c.get('requestId'),
    });

    return c.json({ campaign }, 200);
  });

  return router;
}
