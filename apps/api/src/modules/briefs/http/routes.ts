import {
  ApiErrorEnvelopeSchema,
  ApproveBriefRequestSchema,
  BriefCampaignParamsSchema,
  BriefIdParamsSchema,
  BriefOrganisationParamsSchema,
  BriefQueueQuerySchema,
  BriefQueueResponseSchema,
  BriefResponseSchema,
  GenerateBriefRequestSchema,
  LatestBriefResponseSchema,
  ListBriefsQuerySchema,
  ListBriefsResponseSchema,
  RequestBriefChangesRequestSchema,
  RequestBriefChangesResponseSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { BriefsUseCases } from '../application/use-cases.js';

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
      description: 'Organisation, campaign, or brief not found',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    ...(includeConflict
      ? {
          409: {
            description: 'Invalid brief state or duplicate brief generation',
            content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
          },
        }
      : {}),
  } as const;
}

const listBriefsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/briefs',
  tags: ['Briefs'],
  summary: 'List brief versions for a campaign (oldest version first)',
  request: {
    params: BriefOrganisationParamsSchema,
    query: ListBriefsQuerySchema,
  },
  responses: {
    200: {
      description: 'Campaign brief versions (filtered for client visibility when not staff)',
      content: { 'application/json': { schema: ListBriefsResponseSchema } },
    },
    ...commonErrorResponses(false, false),
  },
});

const generateBriefRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/briefs',
  tags: ['Briefs'],
  summary:
    'Deterministically generate v1 campaign brief from client and knowledge facts (staff only)',
  request: {
    params: BriefOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: GenerateBriefRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Brief v1 generated in staff_review status',
      content: { 'application/json': { schema: BriefResponseSchema } },
    },
    ...commonErrorResponses(true, true),
  },
});

const getLatestBriefRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/brief',
  tags: ['Briefs'],
  summary: 'Get latest visible brief for a campaign',
  request: {
    params: BriefCampaignParamsSchema,
  },
  responses: {
    200: {
      description: 'Latest visible brief for the campaign, or null if none visible yet',
      content: { 'application/json': { schema: LatestBriefResponseSchema } },
    },
    ...commonErrorResponses(false, false),
  },
});

const getBriefRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/briefs/{briefId}',
  tags: ['Briefs'],
  summary: 'Get a brief version by id',
  request: {
    params: BriefIdParamsSchema,
  },
  responses: {
    200: {
      description: 'Brief version details',
      content: { 'application/json': { schema: BriefResponseSchema } },
    },
    ...commonErrorResponses(false, false),
  },
});

const approveBriefRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/briefs/{briefId}/approve',
  tags: ['Briefs'],
  summary: 'Approve a brief (staff review -> client_review/staff_review, or client final approval)',
  request: {
    params: BriefIdParamsSchema,
    body: {
      required: false,
      content: { 'application/json': { schema: ApproveBriefRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated brief after staff or client approval',
      content: { 'application/json': { schema: BriefResponseSchema } },
    },
    ...commonErrorResponses(true, true),
  },
});

const requestBriefChangesRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/briefs/{briefId}/request-changes',
  tags: ['Briefs'],
  summary:
    'Request changes to a client_review brief and create an immutable next version (client only)',
  request: {
    params: BriefIdParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: RequestBriefChangesRequestSchema } },
    },
  },
  responses: {
    200: {
      description:
        'Brief marked changes_requested and immutable next version created in staff_review',
      content: { 'application/json': { schema: RequestBriefChangesResponseSchema } },
    },
    ...commonErrorResponses(true, true),
  },
});

export function createBriefsRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  briefs: BriefsUseCases;
}) {
  const router = createOpenAPIApp();

  const listBriefQueueRoute = createRoute({
    method: 'get',
    path: '/api/v1/brief-queue',
    tags: ['Briefs'],
    summary:
      'List campaigns that need a brief or whose latest brief waits for staff review (staff only)',
    request: { query: BriefQueueQuerySchema },
    responses: {
      200: {
        description: 'Paginated brief review queue',
        content: { 'application/json': { schema: BriefQueueResponseSchema } },
      },
      ...commonErrorResponses(true, false),
    },
  });

  router.use('/api/v1/brief-queue', deps.requireAuth);
  router.use('/api/v1/organisations/:id/briefs', deps.requireAuth);
  router.use('/api/v1/organisations/:id/briefs/*', deps.requireAuth);
  router.use('/api/v1/organisations/:id/campaigns/:campaignId/brief', deps.requireAuth);

  router.openapi(listBriefQueueRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { page, limit } = c.req.valid('query');
    const result = await deps.briefs.listBriefQueue({
      actor: auth,
      page,
      limit,
    });
    return c.json(result, 200);
  });

  router.openapi(listBriefsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    const { campaignId } = c.req.valid('query');
    const result = await deps.briefs.listBriefs({
      actor: auth,
      organisationId: id,
      campaignId,
    });
    return c.json(result, 200);
  });

  router.openapi(generateBriefRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    const { campaignId } = c.req.valid('json');
    const result = await deps.briefs.generateBrief({
      actor: auth,
      organisationId: id,
      campaignId,
      requestId: c.get('requestId') ?? null,
    });
    return c.json(result, 201);
  });

  router.openapi(getLatestBriefRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id, campaignId } = c.req.valid('param');
    const result = await deps.briefs.getLatestBrief({
      actor: auth,
      organisationId: id,
      campaignId,
    });
    return c.json(result, 200);
  });

  router.openapi(getBriefRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id, briefId } = c.req.valid('param');
    const result = await deps.briefs.getBrief({
      actor: auth,
      organisationId: id,
      briefId,
    });
    return c.json(result, 200);
  });

  router.openapi(approveBriefRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id, briefId } = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await deps.briefs.approveBrief({
      actor: auth,
      organisationId: id,
      briefId,
      internalOnly: body?.internalOnly,
      requestId: c.get('requestId') ?? null,
    });
    return c.json(result, 200);
  });

  router.openapi(requestBriefChangesRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id, briefId } = c.req.valid('param');
    const { comment } = c.req.valid('json');
    const result = await deps.briefs.requestBriefChanges({
      actor: auth,
      organisationId: id,
      briefId,
      comment,
      requestId: c.get('requestId') ?? null,
    });
    return c.json(result, 200);
  });

  return router;
}
