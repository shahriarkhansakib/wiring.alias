import { Scalar } from '@scalar/hono-api-reference';
import type { AppContainer } from './composition/container.js';
import { registerHealthRoute } from './health.js';
import {
  createAuthRouter,
  createCsrfOriginMiddleware,
  createRequireAuthMiddleware,
} from './modules/authn/index.js';
import {
  createAccessContextRouter,
  createRequireCustomerAccessMiddleware,
  createRequirePlatformPermissionMiddleware,
} from './modules/authz/index.js';
import { createBriefsRouter } from './modules/briefs/index.js';
import { createCampaignsRouter } from './modules/campaigns/index.js';
import { createConversationsRouter } from './modules/conversations/index.js';
import { createCreativesRouter } from './modules/creatives/index.js';
import { createFactsRouter } from './modules/facts/index.js';
import { createPlansRouter } from './modules/plans/index.js';
import { createPlatformAdminRouter } from './modules/platform-admin/index.js';
import { createPublishingRouter } from './modules/publishing/index.js';
import { createTenancyRouter } from './modules/tenancy/index.js';
import { createErrorHandler } from './shared/http/error-handler.js';
import { createOpenAPIApp } from './shared/http/openapi.js';
import { parseClientRequestId } from './shared/http/request-id.js';
import { requestLogFields } from './shared/http/request-log.js';
import { generateId } from './shared/id.js';

/**
 * Builds the HTTP app from a container: middleware, routes, OpenAPI docs and error handling.
 * Constructs no repositories, use cases or adapters; those come from `createContainer`.
 */
export function createApiApp(container: AppContainer) {
  const {
    env,
    logger,
    database,
    authn,
    authz,
    tenancyUseCases,
    briefs,
    campaigns,
    conversations,
    creatives,
    facts,
    plans,
    publishing,
    platformAdmin,
  } = container;
  const app = createOpenAPIApp();

  app.use('*', async (c, next) => {
    // Always our own id: it reaches the response header, error envelopes and audit rows, so a
    // caller must never choose it (#24). The caller's own id is only logged, and deliberately not
    // put in the context, so no route or audit row can pick it up.
    const requestId = generateId();
    const clientRequestId = parseClientRequestId(c.req.header('x-request-id'));

    c.set('requestId', requestId);
    c.header('x-request-id', requestId);

    const startedAt = Date.now();
    try {
      await next();
    } finally {
      logger.info(
        requestLogFields({
          requestId,
          clientRequestId,
          method: c.req.method,
          path: c.req.path,
          status: c.res.status,
          durationMs: Date.now() - startedAt,
        }),
        'HTTP request completed',
      );
    }
  });

  // After request id and logging, so a CSRF rejection keeps its requestId and is logged.
  app.use('/api/v1/*', createCsrfOriginMiddleware(env.trustedOrigins));

  registerHealthRoute(app, {
    ping: () => database.ping(),
    logger,
    databaseUrl: env.databaseUrl,
  });

  const requireAuth = createRequireAuthMiddleware(authn.sessionResolver);
  const requireCustomerAccess = createRequireCustomerAccessMiddleware(authz.authorizationEngine);

  const authRouter = createAuthRouter({
    handleAuthRequest: authn.handleAuthRequest,
    requireAuth,
  });

  const accessContextRouter = createAccessContextRouter({
    requireAuth,
    requireCustomerAccess,
    authzEngine: authz.authorizationEngine,
  });

  const platformAdminRouter = createPlatformAdminRouter({
    requireAuth,
    requirePlatformPermission: (permission) =>
      createRequirePlatformPermissionMiddleware(authz.authorizationEngine, permission),
    getPlatformStatus: platformAdmin.getPlatformStatus,
    listPlatformAdmins: platformAdmin.listPlatformAdmins,
    provisionPlatformAdmin: platformAdmin.provisionPlatformAdmin,
    updatePlatformSecuritySettings: platformAdmin.updatePlatformSecuritySettings,
    listStaffInvites: platformAdmin.listStaffInvites,
    createStaffInvite: platformAdmin.createStaffInvite,
    revokeStaffInvite: platformAdmin.revokeStaffInvite,
    previewStaffInvite: platformAdmin.previewStaffInvite,
    acceptStaffInvite: platformAdmin.acceptStaffInvite,
  });

  const campaignsRouter = createCampaignsRouter({
    requireAuth,
    campaigns,
  });

  const conversationsRouter = createConversationsRouter({
    requireAuth,
    conversations,
  });

  const factsRouter = createFactsRouter({
    requireAuth,
    facts,
  });

  const plansRouter = createPlansRouter({
    requireAuth,
    plans,
  });

  const briefsRouter = createBriefsRouter({
    requireAuth,
    briefs,
  });

  const creativesRouter = createCreativesRouter({
    requireAuth,
    creatives,
  });

  const publishingRouter = createPublishingRouter({
    requireAuth,
    publishing,
  });

  const tenancyRouter = createTenancyRouter({
    requireAuth,
    ...tenancyUseCases,
  });

  app.route('/', authRouter);
  app.route('/', accessContextRouter);
  app.route('/', briefsRouter);
  app.route('/', campaignsRouter);
  app.route('/', conversationsRouter);
  app.route('/', creativesRouter);
  app.route('/', factsRouter);
  app.route('/', plansRouter);
  app.route('/', platformAdminRouter);
  app.route('/', publishingRouter);
  app.route('/', tenancyRouter);

  app.doc31('/api/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'Alias API',
      version: '0.1.0',
      description: 'Alias modular monolith REST & OpenAPI specification.',
    },
  });

  if (env.nodeEnv !== 'production') {
    app.get(
      '/api/docs',
      Scalar({
        url: '/api/openapi.json',
        pageTitle: 'Alias API Reference',
      }),
    );
  }

  app.notFound((c) => {
    const requestId = c.get('requestId') ?? generateId();
    return c.json(
      {
        error: {
          code: 'NOT_FOUND' as const,
          message: `Route not found: ${c.req.method} ${c.req.path}`,
          requestId,
        },
      },
      404,
    );
  });

  app.onError(createErrorHandler({ logger, databaseUrl: env.databaseUrl }));

  return { app };
}
