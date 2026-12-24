import {
  ApiErrorEnvelopeSchema,
  BoardAssetParamsSchema,
  BoardFolderParamsSchema,
  BoardIdeaParamsSchema,
  CreateBoardAssetRequestSchema,
  CreateBoardFolderRequestSchema,
  CreateBoardIdeaRequestSchema,
  CreativeBoardResponseSchema,
  CreativeCampaignParamsSchema,
  CreativeItemParamsSchema,
  CreativeOrganisationParamsSchema,
  CreativeQueueQuerySchema,
  CreativeQueueResponseSchema,
  CreativeSetParamsSchema,
  CreativeSetResponseSchema,
  ListCreativeSetsResponseSchema,
  RegenerateCreativeRequestSchema,
  RenameBoardFolderRequestSchema,
  ReorderIdsRequestSchema,
  RequestCreativeSetChangesRequestSchema,
  RequestCreativeSetChangesResponseSchema,
  SaveBoardFolderContentsRequestSchema,
  UpdateBoardIdeaRequestSchema,
  UpdateCreativeItemRequestSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { CreativesUseCases } from '../application/use-cases.js';

function errorResponses(includeForbidden = true, includeConflict = false) {
  return {
    400: {
      description: 'Invalid request payload or identifier',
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
      description: 'Resource not found',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    ...(includeConflict
      ? {
          409: {
            description: 'Invalid state transition or conflict',
            content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
          },
        }
      : {}),
  } as const;
}

const listCreativeSetsRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets',
  tags: ['Creatives'],
  summary: 'List creative set versions for a campaign',
  request: { params: CreativeCampaignParamsSchema },
  responses: {
    200: {
      description: 'Creative sets ordered by version',
      content: { 'application/json': { schema: ListCreativeSetsResponseSchema } },
    },
    ...errorResponses(false, false),
  },
});

const generateCreativeSetRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets/generate',
  tags: ['Creatives'],
  summary: 'Generate deterministic v1 creative set (staff only)',
  request: { params: CreativeCampaignParamsSchema },
  responses: {
    201: {
      description: 'Creative set v1 created in staff_review',
      content: { 'application/json': { schema: CreativeSetResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const updateCreativeItemRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets/{setId}/creatives/{creativeId}',
  tags: ['Creatives'],
  summary: 'Edit a creative copy or style while in staff_review (staff only)',
  request: {
    params: CreativeItemParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateCreativeItemRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative set',
      content: { 'application/json': { schema: CreativeSetResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const regenerateCreativeItemRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets/{setId}/creatives/{creativeId}/regenerate',
  tags: ['Creatives'],
  summary: 'Cycle a deterministic creative variant while in staff_review (staff only)',
  request: {
    params: CreativeItemParamsSchema,
    body: {
      required: false,
      content: { 'application/json': { schema: RegenerateCreativeRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative set',
      content: { 'application/json': { schema: CreativeSetResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const internalApproveCreativeSetRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets/{setId}/internal-approve',
  tags: ['Creatives'],
  summary: 'Record internal staff approval while in staff_review (staff only)',
  request: { params: CreativeSetParamsSchema },
  responses: {
    200: {
      description: 'Updated creative set',
      content: { 'application/json': { schema: CreativeSetResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const approveCreativeSetRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets/{setId}/approve',
  tags: ['Creatives'],
  summary: 'Approve creative set (staff: send to client; client: final approval)',
  request: { params: CreativeSetParamsSchema },
  responses: {
    200: {
      description: 'Updated creative set',
      content: { 'application/json': { schema: CreativeSetResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const requestCreativeSetChangesRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/campaigns/{campaignId}/creative-sets/{setId}/request-changes',
  tags: ['Creatives'],
  summary: 'Request changes on a client_review creative set (client only)',
  request: {
    params: CreativeSetParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: RequestCreativeSetChangesRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Current set marked changes_requested and next version created in staff_review',
      content: { 'application/json': { schema: RequestCreativeSetChangesResponseSchema } },
    },
    ...errorResponses(true, true),
  },
});

const getBoardRoute = createRoute({
  method: 'get',
  path: '/api/v1/organisations/{id}/creative-board',
  tags: ['Creative Board'],
  summary: 'Get the organisation creative board (staff only)',
  request: { params: CreativeOrganisationParamsSchema },
  responses: {
    200: {
      description: 'Creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const createBoardAssetRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/creative-board/assets',
  tags: ['Creative Board'],
  summary: 'Add a product or background asset (staff only)',
  request: {
    params: CreativeOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: CreateBoardAssetRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const deleteBoardAssetRoute = createRoute({
  method: 'delete',
  path: '/api/v1/organisations/{id}/creative-board/assets/{assetId}',
  tags: ['Creative Board'],
  summary: 'Delete a board asset and any dependent ideas in one transaction (staff only)',
  request: { params: BoardAssetParamsSchema },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const createBoardIdeaRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/creative-board/ideas',
  tags: ['Creative Board'],
  summary: 'Create an ad idea (staff only)',
  request: {
    params: CreativeOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: CreateBoardIdeaRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const updateBoardIdeaRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}/creative-board/ideas/{ideaId}',
  tags: ['Creative Board'],
  summary: 'Update an ad idea (staff only)',
  request: {
    params: BoardIdeaParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateBoardIdeaRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const deleteBoardIdeaRoute = createRoute({
  method: 'delete',
  path: '/api/v1/organisations/{id}/creative-board/ideas/{ideaId}',
  tags: ['Creative Board'],
  summary: 'Delete an ad idea (staff only)',
  request: { params: BoardIdeaParamsSchema },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const reorderBoardIdeasRoute = createRoute({
  method: 'put',
  path: '/api/v1/organisations/{id}/creative-board/ideas/order',
  tags: ['Creative Board'],
  summary: 'Reorder ad ideas (staff only)',
  request: {
    params: CreativeOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: ReorderIdsRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const selectFinalIdeaRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/creative-board/ideas/{ideaId}/select-final',
  tags: ['Creative Board'],
  summary: 'Select an ad idea as the final ad (staff only)',
  request: { params: BoardIdeaParamsSchema },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const createBoardFolderRoute = createRoute({
  method: 'post',
  path: '/api/v1/organisations/{id}/creative-board/folders',
  tags: ['Creative Board'],
  summary: 'Create a project folder (staff only)',
  request: {
    params: CreativeOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: CreateBoardFolderRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const renameBoardFolderRoute = createRoute({
  method: 'patch',
  path: '/api/v1/organisations/{id}/creative-board/folders/{folderId}',
  tags: ['Creative Board'],
  summary: 'Rename a project folder (staff only)',
  request: {
    params: BoardFolderParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: RenameBoardFolderRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const deleteBoardFolderRoute = createRoute({
  method: 'delete',
  path: '/api/v1/organisations/{id}/creative-board/folders/{folderId}',
  tags: ['Creative Board'],
  summary: 'Delete a project folder and its contents (staff only)',
  request: { params: BoardFolderParamsSchema },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const reorderBoardFoldersRoute = createRoute({
  method: 'put',
  path: '/api/v1/organisations/{id}/creative-board/folders/order',
  tags: ['Creative Board'],
  summary: 'Reorder project folders (staff only)',
  request: {
    params: CreativeOrganisationParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: ReorderIdsRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

const saveBoardFolderContentsRoute = createRoute({
  method: 'put',
  path: '/api/v1/organisations/{id}/creative-board/folders/{folderId}/contents',
  tags: ['Creative Board'],
  summary: 'Replace a project folder contents (staff only)',
  request: {
    params: BoardFolderParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: SaveBoardFolderContentsRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated creative board state',
      content: { 'application/json': { schema: CreativeBoardResponseSchema } },
    },
    ...errorResponses(true, false),
  },
});

export function createCreativesRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  creatives: CreativesUseCases;
}) {
  const router = createOpenAPIApp();

  const listCreativeQueueRoute = createRoute({
    method: 'get',
    path: '/api/v1/creative-queue',
    tags: ['Creatives'],
    summary: 'List campaigns waiting on creatives across all accessible organisations (staff only)',
    request: { query: CreativeQueueQuerySchema },
    responses: {
      200: {
        description: 'Paginated creative queue',
        content: { 'application/json': { schema: CreativeQueueResponseSchema } },
      },
      ...errorResponses(true, false),
    },
  });

  router.use('/api/v1/creative-queue', deps.requireAuth);
  router.use('/api/v1/organisations/:id/campaigns/:campaignId/creative-sets', deps.requireAuth);
  router.use('/api/v1/organisations/:id/campaigns/:campaignId/creative-sets/*', deps.requireAuth);
  router.use('/api/v1/organisations/:id/creative-board', deps.requireAuth);
  router.use('/api/v1/organisations/:id/creative-board/*', deps.requireAuth);

  router.openapi(listCreativeQueueRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { page, limit } = c.req.valid('query');
    return c.json(await deps.creatives.listCreativeQueue({ actor: auth, page, limit }), 200);
  });

  router.openapi(listCreativeSetsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId } = c.req.valid('param');
    return c.json(
      await deps.creatives.listCreativeSets({ actor: auth, organisationId: id, campaignId }),
      200,
    );
  });

  router.openapi(generateCreativeSetRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId } = c.req.valid('param');
    return c.json(
      await deps.creatives.generateCreativeSet({
        actor: auth,
        organisationId: id,
        campaignId,
        requestId: c.get('requestId') ?? null,
      }),
      201,
    );
  });

  router.openapi(updateCreativeItemRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId, setId, creativeId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.creatives.updateCreativeItem({
        actor: auth,
        organisationId: id,
        campaignId,
        setId,
        creativeId,
        ...body,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(regenerateCreativeItemRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId, setId, creativeId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.creatives.regenerateCreativeItem({
        actor: auth,
        organisationId: id,
        campaignId,
        setId,
        creativeId,
        feedback: body?.feedback,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(internalApproveCreativeSetRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId, setId } = c.req.valid('param');
    return c.json(
      await deps.creatives.internalApproveCreativeSet({
        actor: auth,
        organisationId: id,
        campaignId,
        setId,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(approveCreativeSetRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId, setId } = c.req.valid('param');
    return c.json(
      await deps.creatives.approveCreativeSet({
        actor: auth,
        organisationId: id,
        campaignId,
        setId,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(requestCreativeSetChangesRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, campaignId, setId } = c.req.valid('param');
    const { comment } = c.req.valid('json');
    return c.json(
      await deps.creatives.requestCreativeSetChanges({
        actor: auth,
        organisationId: id,
        campaignId,
        setId,
        comment,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(getBoardRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id } = c.req.valid('param');
    return c.json(await deps.creatives.getBoard({ actor: auth, organisationId: id }), 200);
  });

  router.openapi(createBoardAssetRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.creatives.createBoardAsset({
        actor: auth,
        organisationId: id,
        ...body,
        requestId: c.get('requestId') ?? null,
      }),
      201,
    );
  });

  router.openapi(deleteBoardAssetRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, assetId } = c.req.valid('param');
    return c.json(
      await deps.creatives.deleteBoardAsset({
        actor: auth,
        organisationId: id,
        assetId,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(createBoardIdeaRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.creatives.createBoardIdea({
        actor: auth,
        organisationId: id,
        ...body,
        requestId: c.get('requestId') ?? null,
      }),
      201,
    );
  });

  router.openapi(updateBoardIdeaRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, ideaId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.creatives.updateBoardIdea({
        actor: auth,
        organisationId: id,
        ideaId,
        ...body,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(deleteBoardIdeaRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, ideaId } = c.req.valid('param');
    return c.json(
      await deps.creatives.deleteBoardIdea({
        actor: auth,
        organisationId: id,
        ideaId,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(reorderBoardIdeasRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id } = c.req.valid('param');
    const { orderedIds } = c.req.valid('json');
    return c.json(
      await deps.creatives.reorderBoardIdeas({
        actor: auth,
        organisationId: id,
        orderedIds,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(selectFinalIdeaRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, ideaId } = c.req.valid('param');
    return c.json(
      await deps.creatives.selectFinalIdea({
        actor: auth,
        organisationId: id,
        ideaId,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(createBoardFolderRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id } = c.req.valid('param');
    const { name } = c.req.valid('json');
    return c.json(
      await deps.creatives.createBoardFolder({
        actor: auth,
        organisationId: id,
        name,
        requestId: c.get('requestId') ?? null,
      }),
      201,
    );
  });

  router.openapi(renameBoardFolderRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, folderId } = c.req.valid('param');
    const { name } = c.req.valid('json');
    return c.json(
      await deps.creatives.renameBoardFolder({
        actor: auth,
        organisationId: id,
        folderId,
        name,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(deleteBoardFolderRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, folderId } = c.req.valid('param');
    return c.json(
      await deps.creatives.deleteBoardFolder({
        actor: auth,
        organisationId: id,
        folderId,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(reorderBoardFoldersRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id } = c.req.valid('param');
    const { orderedIds } = c.req.valid('json');
    return c.json(
      await deps.creatives.reorderBoardFolders({
        actor: auth,
        organisationId: id,
        orderedIds,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  router.openapi(saveBoardFolderContentsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) throw new UnauthorizedError();
    const { id, folderId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(
      await deps.creatives.saveBoardFolderContents({
        actor: auth,
        organisationId: id,
        folderId,
        ...body,
        requestId: c.get('requestId') ?? null,
      }),
      200,
    );
  });

  return router;
}
