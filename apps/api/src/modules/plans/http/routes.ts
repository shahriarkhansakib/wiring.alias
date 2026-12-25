import {
  ApiErrorEnvelopeSchema,
  ApprovePlanRequestSchema,
  GeneratePlanRequestSchema,
  LatestPlanResponseSchema,
  ListPlansQuerySchema,
  ListPlansResponseSchema,
  PlanCampaignParamsSchema,
  PlanIdParamsSchema,
  PlannerQueueQuerySchema,
  PlannerQueueResponseSchema,
  PlanOrganisationParamsSchema,
  PlanResponseSchema,
  RequestPlanChangesRequestSchema,
  RequestPlanChangesResponseSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { PlansUseCases } from '../application/use-cases.js';

function errorResponses(includeForbidden = false, includeConflict = false) {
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
      description: 'Organisation, campaign, or budget plan not found',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    ...(includeConflict
      ? {
          409: {
            description: 'Brief not approved or budget plan already exists',
            content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
          },
        }
      : {}),
  } as const;
}

const listPlannerQueueRoute = createRoute({
  method: 'get',
  path: '/api/v1/planner-queue',
  tags: ['Plans'],
  summary: 'List campaigns awaiting budget planning or plan review (staff only)',
  request: { query: PlannerQueueQuerySchema },
  responses: {
    200: {
      description: 'Paginated budget planner queue oldest-first',
      content: { 'application/json': { schema: PlannerQueueResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const listPlansRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/plans',
  tags: ['Plans'],
  summary: 'List budget plan versions for a campaign (oldest version first)',
  request: { params: PlanOrganisationParamsSchema, query: ListPlansQuerySchema },
  responses: {
    200: {
      description: 'Budget plan versions (Q1-filtered for clients)',
      content: { 'application/json': { schema: ListPlansResponseSchema } },
    },
    ...errorResponses(false, false),
  },
});

const generatePlanRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/plans',
  tags: ['Plans'],
  summary: 'Deterministically generate v1 budget plan from approved brief (staff only)',
  request: {
    params: PlanOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: GeneratePlanRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Budget plan v1 created in staff_review status',
      content: { 'application/json': { schema: PlanResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const getLatestPlanRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/plan',
  tags: ['Plans'],
  summary: 'Get latest visible budget plan for a campaign',
  request: { params: PlanCampaignParamsSchema },
  responses: {
    200: {
      description: 'Latest visible budget plan or null',
      content: { 'application/json': { schema: LatestPlanResponseSchema } },
    },
    ...errorResponses(false, false),
  },
});

const getPlanRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/plans/{planId}',
  tags: ['Plans'],
  summary: 'Get a budget plan version by id',
  request: { params: PlanIdParamsSchema },
  responses: {
    200: {
      description: 'Budget plan version details',
      content: { 'application/json': { schema: PlanResponseSchema } },
    },
    ...errorResponses(false, false),
  },
});

const approvePlanRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/plans/{planId}/approve',
  tags: ['Plans'],
  summary:
    'Approve a budget plan (staff review -> client_review/staff_review, or client final approval)',
  request: {
    params: PlanIdParamsSchema,
    body: {
      required: false,
      content: { 'application/json': { schema: ApprovePlanRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated budget plan after staff or client approval',
      content: { 'application/json': { schema: PlanResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const requestPlanChangesRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/plans/{planId}/request-changes',
  tags: ['Plans'],
  summary:
    'Request changes to a client_review budget plan and create an immutable next version (client only)',
  request: {
    params: PlanIdParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: RequestPlanChangesRequestSchema } },
    },
  },
  responses: {
    200: {
      description:
        'Budget plan marked changes_requested; immutable next version created in staff_review (hidden by Q1)',
      content: { 'application/json': { schema: RequestPlanChangesResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

function requireIdentity(c: { get: (key: 'auth') => AppEnv['Variables']['auth'] }) {
  const auth = c.get('auth');
  if (!auth) throw new UnauthorizedError();
  return auth;
}

export function createPlansRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  plans: PlansUseCases;
}) {
  const router = createOpenAPIApp();

  router.use('/api/v1/planner-queue', deps.requireAuth);
  router.use('/api/v1/organisations/:id/plans', deps.requireAuth);
  router.use('/api/v1/organisations/:id/plans/*', deps.requireAuth);
  router.use('/api/v1/organisations/:id/campaigns/:campaignId/plan', deps.requireAuth);

  router.openapi(listPlannerQueueRoute, async (c) => {
    const { page, limit, waitingForStaff } = c.req.valid('query');
    return c.json(
      await deps.plans.listPlannerQueue({
        actor: requireIdentity(c),
        page,
        limit,
        waitingForStaff,
      }),
      200,
    );
  });

  router.openapi(listPlansRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { campaignId } = c.req.valid('query');
    return c.json(
      await deps.plans.listPlans({ actor: requireIdentity(c), organisationId: id, campaignId }),
      200,
    );
  });

  router.openapi(generatePlanRoute, async (c) => {
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.plans.generatePlan({
        actor: requireIdentity(c),
        organisationId: id,
        body,
        requestId: c.get('requestId') ?? null,
      }),
      201,
    );
  });

  router.openapi(getLatestPlanRoute, async (c) => {
    const { id, campaignId } = c.req.valid('param');
    return c.json(
      await deps.plans.getLatestPlan({ actor: requireIdentity(c), organisationId: id, campaignId }),
      200,
    );
  });

  router.openapi(getPlanRoute, async (c) => {
    const { id, planId } = c.req.valid('param');
    return c.json(
      await deps.plans.getPlan({ actor: requireIdentity(c), organisationId: id, planId }),
      200,
    );
  });

  router.openapi(approvePlanRoute, async (c) => {
    const { id, planId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.plans.approvePlan({
        actor: requireIdentity(c),
        organisationId: id,
        planId,
        internalOnly: body?.internalOnly,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(requestPlanChangesRoute, async (c) => {
    const { id, planId } = c.req.valid('param');
    const { comment } = c.req.valid('json');
    return c.json(
      await deps.plans.requestPlanChanges({
        actor: requireIdentity(c),
        organisationId: id,
        planId,
        comment,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  return router;
}
