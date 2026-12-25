import {
  AnalyticsPlatformQuerySchema,
  ApiAnalyticsOverviewResponseSchema,
  ApiCampaignInsightResponseSchema,
  ApiErrorEnvelopeSchema,
  ApiMetaConnectionResponseSchema,
  ApiPostAnalyticsResponseSchema,
  ApiPublishedCampaignResponseSchema,
  ApiPublishedPostResponseSchema,
  ConnectMetaRequestSchema,
  CreatePublishedPostRequestSchema,
  DeleteCampaignResultsResponseSchema,
  ListCampaignInsightsResponseSchema,
  ListCampaignMetricsResponseSchema,
  ListPostAnalyticsResponseSchema,
  ListPublishedPostsResponseSchema,
  PublishCampaignRequestSchema,
  PublishingCampaignParamsSchema,
  PublishingInsightParamsSchema,
  PublishingOrgParamsSchema,
  PublishingPostParamsSchema,
  PublishingQueueQuerySchema,
  PublishingQueueResponseSchema,
  PublishingResultParamsSchema,
  RecordCampaignResultsRequestSchema,
  UpdateCampaignResultsRequestSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { NotFoundError, UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { PublishingUseCases } from '../application/use-cases.js';

const errorResponses = {
  400: {
    description: 'Invalid request',
    content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
  },
  401: {
    description: 'Authentication required',
    content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
  },
  403: {
    description: 'Forbidden',
    content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
  },
  404: {
    description: 'Not found',
    content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
  },
  409: {
    description: 'Conflict',
    content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
  },
};

const getMetaConnectionRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/meta-connection',
  tags: ['Publishing'],
  request: { params: PublishingOrgParamsSchema },
  responses: {
    200: {
      description: 'Meta connection status',
      content: { 'application/json': { schema: ApiMetaConnectionResponseSchema } },
    },
    ...errorResponses,
  },
});

const connectMetaRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/meta-connection/connect',
  tags: ['Publishing'],
  request: {
    params: PublishingOrgParamsSchema,
    body: { required: true, content: { 'application/json': { schema: ConnectMetaRequestSchema } } },
  },
  responses: {
    200: {
      description: 'Meta connected (simulated)',
      content: { 'application/json': { schema: ApiMetaConnectionResponseSchema } },
    },
    ...errorResponses,
  },
});

const disconnectMetaRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/meta-connection/disconnect',
  tags: ['Publishing'],
  request: { params: PublishingOrgParamsSchema },
  responses: {
    200: {
      description: 'Meta disconnected (simulated)',
      content: { 'application/json': { schema: ApiMetaConnectionResponseSchema } },
    },
    ...errorResponses,
  },
});

const listPublishingQueueRoute = createRoute({
  method: 'get',
  path: '/api/v1/publishing-queue',
  tags: ['Publishing'],
  request: {
    query: PublishingQueueQuerySchema,
  },
  responses: {
    200: {
      description: 'Staff publishing queue',
      content: { 'application/json': { schema: PublishingQueueResponseSchema } },
    },
    ...errorResponses,
  },
});

const publishCampaignRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/publish',
  tags: ['Publishing'],
  request: {
    params: PublishingCampaignParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: PublishCampaignRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Campaign published',
      content: { 'application/json': { schema: ApiPublishedCampaignResponseSchema } },
    },
    ...errorResponses,
  },
});

const pauseCampaignRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/pause',
  tags: ['Publishing'],
  request: {
    params: PublishingCampaignParamsSchema,
  },
  responses: {
    200: {
      description: 'Campaign paused',
      content: { 'application/json': { schema: ApiPublishedCampaignResponseSchema } },
    },
    ...errorResponses,
  },
});

const resumeCampaignRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/resume',
  tags: ['Publishing'],
  request: {
    params: PublishingCampaignParamsSchema,
  },
  responses: {
    200: {
      description: 'Campaign resumed',
      content: { 'application/json': { schema: ApiPublishedCampaignResponseSchema } },
    },
    ...errorResponses,
  },
});

const endCampaignRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/end',
  tags: ['Publishing'],
  request: {
    params: PublishingCampaignParamsSchema,
  },
  responses: {
    200: {
      description: 'Campaign ended',
      content: { 'application/json': { schema: ApiPublishedCampaignResponseSchema } },
    },
    ...errorResponses,
  },
});

const getPublishedCampaignRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/published',
  tags: ['Publishing'],
  request: { params: PublishingCampaignParamsSchema },
  responses: {
    200: {
      description: 'Published campaign',
      content: { 'application/json': { schema: ApiPublishedCampaignResponseSchema } },
    },
    ...errorResponses,
  },
});

const listPublishedPostsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/published-posts',
  tags: ['Publishing'],
  request: { params: PublishingOrgParamsSchema },
  responses: {
    200: {
      description: 'Published posts list',
      content: { 'application/json': { schema: ListPublishedPostsResponseSchema } },
    },
    ...errorResponses,
  },
});

const createPublishedPostRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/posts',
  tags: ['Publishing'],
  request: {
    params: PublishingCampaignParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: CreatePublishedPostRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Published post created',
      content: { 'application/json': { schema: ApiPublishedPostResponseSchema } },
    },
    ...errorResponses,
  },
});

const getPublishedPostRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/published-posts/{postId}',
  tags: ['Publishing'],
  request: { params: PublishingPostParamsSchema },
  responses: {
    200: {
      description: 'Published post',
      content: { 'application/json': { schema: ApiPublishedPostResponseSchema } },
    },
    ...errorResponses,
  },
});

const recordCampaignResultsRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/results',
  tags: ['Publishing'],
  request: {
    params: PublishingCampaignParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: RecordCampaignResultsRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Campaign metrics recorded',
      content: {
        'application/json': { schema: ListCampaignMetricsResponseSchema.shape.items.element },
      },
    },
    ...errorResponses,
  },
});

const updateCampaignResultsRoute = createRoute({
  method: 'put',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/results/{resultId}',
  tags: ['Publishing'],
  summary: 'Correct a recorded period (staff only)',
  request: {
    params: PublishingResultParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateCampaignResultsRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Campaign metrics corrected',
      content: {
        'application/json': { schema: ListCampaignMetricsResponseSchema.shape.items.element },
      },
    },
    ...errorResponses,
  },
});

const deleteCampaignResultsRoute = createRoute({
  method: 'delete',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/results/{resultId}',
  tags: ['Publishing'],
  summary: 'Delete a recorded period (staff only)',
  request: { params: PublishingResultParamsSchema },
  responses: {
    200: {
      description: 'Campaign metrics deleted',
      content: { 'application/json': { schema: DeleteCampaignResultsResponseSchema } },
    },
    ...errorResponses,
  },
});

const listCampaignMetricsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/metrics',
  tags: ['Publishing'],
  request: { params: PublishingCampaignParamsSchema },
  responses: {
    200: {
      description: 'Campaign metrics list',
      content: { 'application/json': { schema: ListCampaignMetricsResponseSchema } },
    },
    ...errorResponses,
  },
});

const listCampaignInsightsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/insights',
  tags: ['Publishing'],
  request: { params: PublishingCampaignParamsSchema },
  responses: {
    200: {
      description: 'Campaign insights list (D14 redacted for clients)',
      content: { 'application/json': { schema: ListCampaignInsightsResponseSchema } },
    },
    ...errorResponses,
  },
});

const getCampaignInsightRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/insights/{insightId}',
  tags: ['Publishing'],
  request: { params: PublishingInsightParamsSchema },
  responses: {
    200: {
      description: 'Campaign insight (D14 redacted for clients)',
      content: { 'application/json': { schema: ApiCampaignInsightResponseSchema } },
    },
    ...errorResponses,
  },
});

const getAnalyticsOverviewRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/analytics/overview',
  tags: ['Publishing'],
  request: {
    params: PublishingOrgParamsSchema,
    query: AnalyticsPlatformQuerySchema,
  },
  responses: {
    200: {
      description: 'Analytics overview',
      content: { 'application/json': { schema: ApiAnalyticsOverviewResponseSchema } },
    },
    ...errorResponses,
  },
});

const listPostAnalyticsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/analytics/posts',
  tags: ['Publishing'],
  request: {
    params: PublishingOrgParamsSchema,
    query: AnalyticsPlatformQuerySchema,
  },
  responses: {
    200: {
      description: 'Post analytics list',
      content: { 'application/json': { schema: ListPostAnalyticsResponseSchema } },
    },
    ...errorResponses,
  },
});

const getPostAnalyticsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/published-posts/{postId}/analytics',
  tags: ['Publishing'],
  request: { params: PublishingPostParamsSchema },
  responses: {
    200: {
      description: 'Post analytics detail',
      content: { 'application/json': { schema: ApiPostAnalyticsResponseSchema } },
    },
    ...errorResponses,
  },
});

function requireIdentity(c: { get: (key: 'auth') => AppEnv['Variables']['auth'] }) {
  const auth = c.get('auth');
  if (!auth) throw new UnauthorizedError('Authentication required');
  return auth;
}

export function createPublishingRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  publishing: PublishingUseCases;
}) {
  const app = createOpenAPIApp();
  const { requireAuth, publishing } = deps;

  app.use('/api/v1/publishing-queue', requireAuth);
  app.use('/api/v1/organisations/*/meta-connection', requireAuth);
  app.use('/api/v1/organisations/*/meta-connection/*', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/publish', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/pause', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/resume', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/end', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/published', requireAuth);
  app.use('/api/v1/organisations/*/published-posts', requireAuth);
  app.use('/api/v1/organisations/*/published-posts/*', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/posts', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/results', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/results/*', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/metrics', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/insights', requireAuth);
  app.use('/api/v1/organisations/*/campaigns/*/insights/*', requireAuth);
  app.use('/api/v1/organisations/*/analytics/*', requireAuth);

  app.openapi(getMetaConnectionRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await publishing.getMetaConnection(requireIdentity(c), id), 200);
  });

  app.openapi(connectMetaRoute, async (c) => {
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await publishing.connectMeta(requireIdentity(c), id, body, c.get('requestId') ?? null),
      200,
    );
  });

  app.openapi(disconnectMetaRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(
      await publishing.disconnectMeta(requireIdentity(c), id, c.get('requestId') ?? null),
      200,
    );
  });

  app.openapi(listPublishingQueueRoute, async (c) => {
    const query = c.req.valid('query');
    return c.json(await publishing.listPublishingQueue(requireIdentity(c), query), 200);
  });

  app.openapi(publishCampaignRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await publishing.publishCampaign(
        requireIdentity(c),
        id,
        campaignId,
        body,
        c.get('requestId') ?? null,
      ),
      201,
    );
  });

  app.openapi(pauseCampaignRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    return c.json(
      await publishing.pauseCampaign(
        requireIdentity(c),
        id,
        campaignId,
        c.get('requestId') ?? null,
      ),
      200,
    );
  });

  app.openapi(resumeCampaignRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    return c.json(
      await publishing.resumeCampaign(
        requireIdentity(c),
        id,
        campaignId,
        c.get('requestId') ?? null,
      ),
      200,
    );
  });

  app.openapi(endCampaignRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    return c.json(
      await publishing.endCampaign(requireIdentity(c), id, campaignId, c.get('requestId') ?? null),
      200,
    );
  });

  app.openapi(getPublishedCampaignRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    const row = await publishing.getPublishedCampaign(requireIdentity(c), id, campaignId);
    if (!row) throw new NotFoundError('Published campaign not found');
    return c.json(row, 200);
  });

  app.openapi(listPublishedPostsRoute, async (c) => {
    const { id } = c.req.valid('param');
    const items = await publishing.listPublishedPosts(requireIdentity(c), id);
    return c.json({ items }, 200);
  });

  app.openapi(createPublishedPostRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await publishing.createPublishedPost(requireIdentity(c), id, campaignId, body),
      201,
    );
  });

  app.openapi(getPublishedPostRoute, async (c) => {
    const { id, postId } = c.req.valid('param');
    return c.json(await publishing.getPublishedPost(requireIdentity(c), id, postId), 200);
  });

  app.openapi(recordCampaignResultsRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await publishing.recordCampaignResults(
        requireIdentity(c),
        id,
        campaignId,
        body,
        c.get('requestId') ?? null,
      ),
      201,
    );
  });

  app.openapi(updateCampaignResultsRoute, async (c) => {
    const { id, campaignId, resultId } = c.req.valid('param');
    return c.json(
      await publishing.updateCampaignResults(
        requireIdentity(c),
        id,
        campaignId,
        resultId,
        c.req.valid('json'),
        c.get('requestId') ?? null,
      ),
      200,
    );
  });

  app.openapi(deleteCampaignResultsRoute, async (c) => {
    const { id, campaignId, resultId } = c.req.valid('param');
    return c.json(
      await publishing.deleteCampaignResults(
        requireIdentity(c),
        id,
        campaignId,
        resultId,
        c.get('requestId') ?? null,
      ),
      200,
    );
  });

  app.openapi(listCampaignMetricsRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    const items = await publishing.listCampaignMetrics(requireIdentity(c), id, campaignId);
    return c.json({ items }, 200);
  });

  app.openapi(listCampaignInsightsRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    const items = await publishing.listCampaignInsights(requireIdentity(c), id, campaignId);
    return c.json({ items }, 200);
  });

  app.openapi(getCampaignInsightRoute, async (c) => {
    const { id, campaignId, insightId } = c.req.valid('param');
    return c.json(
      await publishing.getCampaignInsight(requireIdentity(c), id, campaignId, insightId),
      200,
    );
  });

  app.openapi(getAnalyticsOverviewRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { platform } = c.req.valid('query');
    return c.json(await publishing.getAnalyticsOverview(requireIdentity(c), id, platform), 200);
  });

  app.openapi(listPostAnalyticsRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { platform } = c.req.valid('query');
    const items = await publishing.listPostAnalytics(requireIdentity(c), id, platform);
    return c.json({ items }, 200);
  });

  app.openapi(getPostAnalyticsRoute, async (c) => {
    const { id, postId } = c.req.valid('param');
    return c.json(await publishing.getPostAnalytics(requireIdentity(c), id, postId), 200);
  });

  return app;
}
