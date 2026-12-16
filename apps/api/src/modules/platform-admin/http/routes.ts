import {
  AcceptPlatformInviteResponseSchema,
  ApiErrorEnvelopeSchema,
  CreatePlatformInviteRequestSchema,
  CreatePlatformInviteResponseSchema,
  ListPlatformAdminsResponseSchema,
  ListPlatformInvitesResponseSchema,
  PlatformInviteTokenRequestSchema,
  PlatformSecuritySettingsDtoSchema,
  PlatformStatusResponseSchema,
  PreviewPlatformInviteResponseSchema,
  ProvisionPlatformAdminRequestSchema,
  ProvisionPlatformAdminResponseSchema,
  RevokePlatformInviteParamsSchema,
  RevokePlatformInviteResponseSchema,
  UpdatePlatformSecuritySettingsRequestSchema,
} from '@alias/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { ForbiddenError, UnauthorizedError } from '../../../shared/errors.js';
import { createOpenAPIApp } from '../../../shared/http/openapi.js';
import type { AppEnv } from '../../../shared/http/types.js';
import type { PlatformPermission, PlatformRoleKey } from '../../authz/index.js';
import type {
  AcceptStaffInviteInput,
  AcceptStaffInviteResult,
  CreateStaffInviteInput,
  CreateStaffInviteResult,
  PlatformAdminRosterItem,
  PlatformInviteSummary,
  PlatformSecuritySettingsResult,
  PlatformStatusSummary,
  PreviewStaffInviteInput,
  PreviewStaffInviteResult,
  ProvisionPlatformAdminInput,
  RevokeStaffInviteInput,
  UpdatePlatformSecuritySettingsInput,
} from '../domain/types.js';

const getPlatformStatusRoute = createRoute({
  method: 'get',
  path: '/api/v1/platform/status',
  tags: ['Platform Admin'],
  summary: 'Get platform operational status (MFA required)',
  responses: {
    200: {
      description: 'Platform operational summary',
      content: {
        'application/json': {
          schema: PlatformStatusResponseSchema,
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
      description: 'Platform admin access and MFA required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const listPlatformAdminsRoute = createRoute({
  method: 'get',
  path: '/api/v1/platform/admins',
  tags: ['Platform Admin'],
  summary: 'List platform administrators (MFA required)',
  responses: {
    200: {
      description: 'Platform administrator roster',
      content: {
        'application/json': {
          schema: ListPlatformAdminsResponseSchema,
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
      description: 'Platform admin access and MFA required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const provisionPlatformAdminRoute = createRoute({
  method: 'post',
  path: '/api/v1/platform/admins',
  tags: ['Platform Admin'],
  summary: 'Provision a verified user as platform_admin (super_admin + MFA required)',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: ProvisionPlatformAdminRequestSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Platform administrator provisioned',
      content: {
        'application/json': {
          schema: ProvisionPlatformAdminResponseSchema,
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
    403: {
      description: 'Super admin access and MFA required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    404: {
      description: 'Target user not found',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    409: {
      description: 'Target user unverified or already an admin',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const patchPlatformSecuritySettingsRoute = createRoute({
  method: 'patch',
  path: '/api/v1/platform/security-settings',
  tags: ['Platform Admin'],
  summary: 'Toggle platform-wide 2FA requirement (super_admin only)',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: UpdatePlatformSecuritySettingsRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Updated platform security settings',
      content: {
        'application/json': {
          schema: PlatformSecuritySettingsDtoSchema,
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
    403: {
      description: 'Super admin access required',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
    409: {
      description:
        'Calling super_admin must enable personal 2FA before enforcing platform-wide 2FA',
      content: {
        'application/json': {
          schema: ApiErrorEnvelopeSchema,
        },
      },
    },
  },
});

const listStaffInvitesRoute = createRoute({
  method: 'get',
  path: '/api/v1/platform/invites',
  tags: ['Platform Admin'],
  summary: 'List staff invite links (super_admin + MFA required)',
  responses: {
    200: {
      description: 'Staff invite list',
      content: { 'application/json': { schema: ListPlatformInvitesResponseSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    403: {
      description: 'Super admin access and MFA required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  },
});

const createStaffInviteRoute = createRoute({
  method: 'post',
  path: '/api/v1/platform/invites',
  tags: ['Platform Admin'],
  summary: 'Create a single-use staff invite link (super_admin + MFA required)',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: CreatePlatformInviteRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Staff invite created',
      content: { 'application/json': { schema: CreatePlatformInviteResponseSchema } },
    },
    400: {
      description: 'Invalid request payload',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    403: {
      description: 'Super admin access and MFA required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  },
});

const revokeStaffInviteRoute = createRoute({
  method: 'post',
  path: '/api/v1/platform/invites/{id}/revoke',
  tags: ['Platform Admin'],
  summary: 'Revoke a pending staff invite link (super_admin + MFA required)',
  request: {
    params: RevokePlatformInviteParamsSchema,
  },
  responses: {
    200: {
      description: 'Staff invite revoked',
      content: { 'application/json': { schema: RevokePlatformInviteResponseSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    403: {
      description: 'Super admin access and MFA required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    404: {
      description: 'Invite not found',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    409: {
      description: 'Invite already used or revoked',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  },
});

const previewStaffInviteRoute = createRoute({
  method: 'post',
  path: '/api/v1/platform/invites/preview',
  tags: ['Platform Admin'],
  summary: 'Preview a staff invite token before accepting',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: PlatformInviteTokenRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Invite token is valid',
      content: { 'application/json': { schema: PreviewPlatformInviteResponseSchema } },
    },
    400: {
      description: 'Invite link is invalid, expired, or already used',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  },
});

const acceptStaffInviteRoute = createRoute({
  method: 'post',
  path: '/api/v1/platform/invites/accept',
  tags: ['Platform Admin'],
  summary: 'Accept a staff invite link for the signed-in user',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: PlatformInviteTokenRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Invite accepted and platform role assigned',
      content: { 'application/json': { schema: AcceptPlatformInviteResponseSchema } },
    },
    400: {
      description: 'Invite link is invalid, expired, or already used',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    401: {
      description: 'Authentication required',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
    409: {
      description: 'User already holds a platform role or email is unverified',
      content: { 'application/json': { schema: ApiErrorEnvelopeSchema } },
    },
  },
});

export function createPlatformAdminRouter(deps: {
  requireAuth: MiddlewareHandler<AppEnv>;
  requirePlatformPermission: (permission: PlatformPermission) => MiddlewareHandler<AppEnv>;
  getPlatformStatus: (actor: {
    userId: string;
    email: string;
    roleKey: PlatformRoleKey;
  }) => Promise<PlatformStatusSummary>;
  listPlatformAdmins: () => Promise<{ admins: PlatformAdminRosterItem[] }>;
  provisionPlatformAdmin: (input: ProvisionPlatformAdminInput) => Promise<PlatformAdminRosterItem>;
  updatePlatformSecuritySettings: (
    input: UpdatePlatformSecuritySettingsInput,
  ) => Promise<PlatformSecuritySettingsResult>;
  listStaffInvites: () => Promise<{ invites: PlatformInviteSummary[] }>;
  createStaffInvite: (input: CreateStaffInviteInput) => Promise<CreateStaffInviteResult>;
  revokeStaffInvite: (input: RevokeStaffInviteInput) => Promise<{ invite: PlatformInviteSummary }>;
  previewStaffInvite: (input: PreviewStaffInviteInput) => Promise<PreviewStaffInviteResult>;
  acceptStaffInvite: (input: AcceptStaffInviteInput) => Promise<AcceptStaffInviteResult>;
}) {
  const router = createOpenAPIApp();

  router.use(
    '/api/v1/platform/status',
    deps.requireAuth,
    deps.requirePlatformPermission('platform:status:read'),
  );
  router.openapi(getPlatformStatusRoute, async (c) => {
    const accessContext = c.get('accessContext');
    if (!accessContext?.platformRoleKey) {
      throw new ForbiddenError('Platform administrator access required');
    }

    const summary = await deps.getPlatformStatus({
      userId: accessContext.user.userId,
      email: accessContext.user.email,
      roleKey: accessContext.platformRoleKey,
    });

    return c.json(summary, 200);
  });

  router.use('/api/v1/platform/admins', deps.requireAuth);
  router.use('/api/v1/platform/admins', async (c, next) => {
    const permission: PlatformPermission =
      c.req.method === 'POST' ? 'platform:admins:manage' : 'platform:status:read';
    return deps.requirePlatformPermission(permission)(c, next);
  });

  router.openapi(listPlatformAdminsRoute, async (c) => {
    const result = await deps.listPlatformAdmins();
    return c.json(result, 200);
  });

  router.openapi(provisionPlatformAdminRoute, async (c) => {
    const accessContext = c.get('accessContext');
    if (!accessContext?.platformRoleKey) {
      throw new UnauthorizedError('Platform administrator access required');
    }

    const body = c.req.valid('json');
    const admin = await deps.provisionPlatformAdmin({
      actorUserId: accessContext.user.userId,
      actorRoleKey: accessContext.platformRoleKey,
      email: body.email,
      roleKey: body.roleKey,
      reason: body.reason,
      requestId: c.get('requestId'),
    });

    return c.json({ admin }, 201);
  });

  router.use(
    '/api/v1/platform/security-settings',
    deps.requireAuth,
    deps.requirePlatformPermission('platform:admins:manage'),
  );
  router.openapi(patchPlatformSecuritySettingsRoute, async (c) => {
    const accessContext = c.get('accessContext');
    if (!accessContext?.platformRoleKey) {
      throw new UnauthorizedError('Platform administrator access required');
    }

    const body = c.req.valid('json');
    const settings = await deps.updatePlatformSecuritySettings({
      actorUserId: accessContext.user.userId,
      actorMfaEnabled: accessContext.user.mfaEnabled,
      requirePlatformMfa: body.requirePlatformMfa,
      requestId: c.get('requestId'),
    });

    return c.json(settings, 200);
  });

  router.use(
    '/api/v1/platform/invites',
    deps.requireAuth,
    deps.requirePlatformPermission('platform:admins:manage'),
  );
  router.openapi(listStaffInvitesRoute, async (c) => {
    const result = await deps.listStaffInvites();
    return c.json(result, 200);
  });

  router.openapi(createStaffInviteRoute, async (c) => {
    const accessContext = c.get('accessContext');
    if (!accessContext?.platformRoleKey) {
      throw new UnauthorizedError('Platform administrator access required');
    }

    const body = c.req.valid('json');
    const result = await deps.createStaffInvite({
      actorUserId: accessContext.user.userId,
      actorRoleKey: accessContext.platformRoleKey,
      roleKey: body.roleKey,
      expiresInHours: body.expiresInHours,
      requestId: c.get('requestId'),
    });

    return c.json(result, 201);
  });

  router.use('/api/v1/platform/invites/preview', deps.requireAuth);
  router.openapi(previewStaffInviteRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await deps.previewStaffInvite({ token: body.token });
    return c.json(result, 200);
  });

  router.use('/api/v1/platform/invites/accept', deps.requireAuth);
  router.openapi(acceptStaffInviteRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError('Authentication required');
    }

    const body = c.req.valid('json');
    const result = await deps.acceptStaffInvite({
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorEmailVerified: auth.emailVerified,
      token: body.token,
      requestId: c.get('requestId'),
    });

    return c.json(result, 200);
  });

  router.use(
    '/api/v1/platform/invites/:id/revoke',
    deps.requireAuth,
    deps.requirePlatformPermission('platform:admins:manage'),
  );
  router.openapi(revokeStaffInviteRoute, async (c) => {
    const accessContext = c.get('accessContext');
    if (!accessContext?.platformRoleKey) {
      throw new UnauthorizedError('Platform administrator access required');
    }

    const params = c.req.valid('param');
    const result = await deps.revokeStaffInvite({
      actorUserId: accessContext.user.userId,
      actorRoleKey: accessContext.platformRoleKey,
      inviteId: params.id,
      requestId: c.get('requestId'),
    });

    return c.json(result, 200);
  });

  return router;
}
