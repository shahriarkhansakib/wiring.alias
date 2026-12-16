import {
  type AuditLogPort,
  AuditRejectedError,
  runWithRejectionAudit,
} from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors.js';
import type { UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthUserLookupPort, AuthUserRecord } from '../../authn/index.js';
import {
  type AuthorizationRepositoryPort,
  canManagePlatformRole,
  type PlatformInviteRecord,
} from '../../authz/index.js';
import {
  generateInviteToken,
  hashInviteToken,
  resolveInviteStatus,
} from '../domain/invite-token.js';
import type {
  AcceptStaffInviteInput,
  AcceptStaffInviteResult,
  CreateStaffInviteInput,
  CreateStaffInviteResult,
  PlatformInviteSummary,
  PlatformInviteUserSummary,
  PreviewStaffInviteInput,
  PreviewStaffInviteResult,
  RevokeStaffInviteInput,
} from '../domain/types.js';

export const INVITE_INVALID_MESSAGE =
  'This invite link is invalid, expired, or has already been used.';

function toUserSummary(
  userId: string | null,
  userById: Map<string, AuthUserRecord>,
): PlatformInviteUserSummary | null {
  if (!userId) {
    return null;
  }
  const user = userById.get(userId);
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

function toInviteSummary(
  record: PlatformInviteRecord,
  userById: Map<string, AuthUserRecord>,
  now: Date,
): PlatformInviteSummary {
  return {
    id: record.id,
    roleKey: record.roleKey,
    status: resolveInviteStatus(record, now),
    expiresAt: record.expiresAt.toISOString(),
    usedAt: record.usedAt ? record.usedAt.toISOString() : null,
    usedByUser: toUserSummary(record.usedByUserId, userById),
    revokedAt: record.revokedAt ? record.revokedAt.toISOString() : null,
    createdByUser: toUserSummary(record.createdByUserId, userById),
    createdAt: record.createdAt.toISOString(),
  };
}

export function createCreateStaffInviteUseCase(deps: {
  unitOfWork: UnitOfWork;
  authorizationRepository: AuthorizationRepositoryPort;
  authUserLookup: AuthUserLookupPort;
  auditLog: AuditLogPort;
}) {
  return async function createStaffInvite(
    input: CreateStaffInviteInput,
  ): Promise<CreateStaffInviteResult> {
    if (!canManagePlatformRole(input.actorRoleKey, input.roleKey)) {
      await deps.auditLog.append({
        actorUserId: input.actorUserId,
        actorType: 'admin',
        action: 'platform.invite.create.rejected',
        outcome: 'rejected',
        targetType: 'platform_invite',
        targetId: null,
        requestId: input.requestId,
        metadata: {
          targetRoleKey: input.roleKey,
          reason: 'INSUFFICIENT_ROLE_HIERARCHY',
        },
      });
      throw new ForbiddenError('Insufficient platform role hierarchy to create staff invite');
    }

    return deps.unitOfWork.runInTransaction(async (tx) => {
      const role = await deps.authorizationRepository.findRoleByKey(input.roleKey, tx);
      if (!role) {
        throw new InternalError(`System role ${input.roleKey} is not seeded`);
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + input.expiresInHours * 60 * 60 * 1000);
      const token = generateInviteToken();
      const tokenHash = hashInviteToken(token);

      const created = await deps.authorizationRepository.createPlatformInvite(
        {
          tokenHash,
          roleId: role.id,
          roleKey: input.roleKey,
          expiresAt,
          createdByUserId: input.actorUserId,
        },
        tx,
      );

      await deps.auditLog.append(
        {
          actorUserId: input.actorUserId,
          actorType: 'admin',
          action: 'platform.invite.created',
          outcome: 'success',
          targetType: 'platform_invite',
          targetId: created.id,
          requestId: input.requestId,
          metadata: {
            roleKey: created.roleKey,
            expiresAt: created.expiresAt.toISOString(),
          },
        },
        tx,
      );

      const users = await deps.authUserLookup.findByIds([input.actorUserId], tx);
      const userById = new Map(users.map((user) => [user.id, user]));

      return {
        invite: toInviteSummary(created, userById, now),
        token,
      };
    });
  };
}

export function createListStaffInvitesUseCase(deps: {
  authorizationRepository: AuthorizationRepositoryPort;
  authUserLookup: AuthUserLookupPort;
}) {
  return async function listStaffInvites(): Promise<{ invites: PlatformInviteSummary[] }> {
    const records = await deps.authorizationRepository.listPlatformInvites();
    const userIds = Array.from(
      new Set(
        records
          .flatMap((record) => [record.createdByUserId, record.usedByUserId])
          .filter((id): id is string => id !== null),
      ),
    );
    const users = await deps.authUserLookup.findByIds(userIds);
    const userById = new Map(users.map((user) => [user.id, user]));
    const now = new Date();

    return {
      invites: records.map((record) => toInviteSummary(record, userById, now)),
    };
  };
}

export function createRevokeStaffInviteUseCase(deps: {
  unitOfWork: UnitOfWork;
  authorizationRepository: AuthorizationRepositoryPort;
  authUserLookup: AuthUserLookupPort;
  auditLog: AuditLogPort;
}) {
  return async function revokeStaffInvite(
    input: RevokeStaffInviteInput,
  ): Promise<{ invite: PlatformInviteSummary }> {
    if (!canManagePlatformRole(input.actorRoleKey, 'platform_admin')) {
      await deps.auditLog.append({
        actorUserId: input.actorUserId,
        actorType: 'admin',
        action: 'platform.invite.revoke.rejected',
        outcome: 'rejected',
        targetType: 'platform_invite',
        targetId: input.inviteId,
        requestId: input.requestId,
        metadata: {
          reason: 'INSUFFICIENT_ROLE_HIERARCHY',
        },
      });
      throw new ForbiddenError('Insufficient platform role hierarchy to revoke staff invite');
    }

    return runWithRejectionAudit(deps.auditLog, () =>
      deps.unitOfWork.runInTransaction(async (tx) => {
        const now = new Date();
        const revoked = await deps.authorizationRepository.revokePlatformInvite(
          {
            id: input.inviteId,
            revokedByUserId: input.actorUserId,
            now,
          },
          tx,
        );

        if (!revoked) {
          const existing = await deps.authorizationRepository.findPlatformInviteById(
            input.inviteId,
            tx,
          );
          if (!existing) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actorUserId,
                actorType: 'admin',
                action: 'platform.invite.revoke.rejected',
                outcome: 'rejected',
                targetType: 'platform_invite',
                targetId: input.inviteId,
                requestId: input.requestId,
                metadata: { reason: 'INVITE_NOT_FOUND' },
              },
              new NotFoundError('Staff invite not found'),
            );
          }

          if (existing.usedAt !== null) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actorUserId,
                actorType: 'admin',
                action: 'platform.invite.revoke.rejected',
                outcome: 'rejected',
                targetType: 'platform_invite',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: { reason: 'INVITE_ALREADY_USED' },
              },
              new ConflictError('Invite has already been used'),
            );
          }

          throw new AuditRejectedError(
            {
              actorUserId: input.actorUserId,
              actorType: 'admin',
              action: 'platform.invite.revoke.rejected',
              outcome: 'rejected',
              targetType: 'platform_invite',
              targetId: existing.id,
              requestId: input.requestId,
              metadata: { reason: 'INVITE_ALREADY_REVOKED' },
            },
            new ConflictError('Invite has already been revoked'),
          );
        }

        await deps.auditLog.append(
          {
            actorUserId: input.actorUserId,
            actorType: 'admin',
            action: 'platform.invite.revoked',
            outcome: 'success',
            targetType: 'platform_invite',
            targetId: revoked.id,
            requestId: input.requestId,
            metadata: {
              roleKey: revoked.roleKey,
            },
          },
          tx,
        );

        const userIds = [revoked.createdByUserId, revoked.usedByUserId].filter(
          (id): id is string => id !== null,
        );
        const users = await deps.authUserLookup.findByIds(userIds, tx);
        const userById = new Map(users.map((user) => [user.id, user]));

        return {
          invite: toInviteSummary(revoked, userById, now),
        };
      }),
    );
  };
}

export function createPreviewStaffInviteUseCase(deps: {
  authorizationRepository: AuthorizationRepositoryPort;
}) {
  return async function previewStaffInvite(
    input: PreviewStaffInviteInput,
  ): Promise<PreviewStaffInviteResult> {
    const tokenHash = hashInviteToken(input.token);
    const invite = await deps.authorizationRepository.findPlatformInviteByTokenHash(tokenHash);
    const now = new Date();
    if (!invite || resolveInviteStatus(invite, now) !== 'pending') {
      throw new ValidationError(INVITE_INVALID_MESSAGE);
    }

    return {
      valid: true,
      roleKey: invite.roleKey,
      expiresAt: invite.expiresAt.toISOString(),
    };
  };
}

export function createAcceptStaffInviteUseCase(deps: {
  unitOfWork: UnitOfWork;
  authorizationRepository: AuthorizationRepositoryPort;
  auditLog: AuditLogPort;
  requireEmailVerification?: boolean;
}) {
  const requireEmailVerification = deps.requireEmailVerification ?? true;

  return async function acceptStaffInvite(
    input: AcceptStaffInviteInput,
  ): Promise<AcceptStaffInviteResult> {
    const tokenHash = hashInviteToken(input.token);

    return runWithRejectionAudit(deps.auditLog, () =>
      deps.unitOfWork.runInTransaction(async (tx) => {
        if (requireEmailVerification && !input.actorEmailVerified) {
          throw new AuditRejectedError(
            {
              actorUserId: input.actorUserId,
              actorType: 'user',
              action: 'platform.invite.accept.rejected',
              outcome: 'rejected',
              targetType: 'platform_invite',
              targetId: null,
              requestId: input.requestId,
              metadata: { reason: 'USER_NOT_VERIFIED' },
            },
            new ConflictError(
              'Verify your email address before accepting a staff invite',
              'USER_NOT_VERIFIED',
            ),
          );
        }

        const existingAssignment =
          await deps.authorizationRepository.findActivePlatformAssignmentByUserId(
            input.actorUserId,
            tx,
          );
        if (existingAssignment) {
          throw new AuditRejectedError(
            {
              actorUserId: input.actorUserId,
              actorType: 'user',
              action: 'platform.invite.accept.rejected',
              outcome: 'rejected',
              targetType: 'platform_invite',
              targetId: null,
              requestId: input.requestId,
              metadata: {
                existingRoleKey: existingAssignment.roleKey,
                reason: 'USER_ALREADY_ADMIN',
              },
            },
            new ConflictError(
              'Your account already holds an active platform staff role',
              'USER_ALREADY_ADMIN',
            ),
          );
        }

        const now = new Date();
        const consumed = await deps.authorizationRepository.consumePlatformInvite(
          {
            tokenHash,
            usedByUserId: input.actorUserId,
            now,
          },
          tx,
        );

        if (!consumed) {
          const existing = await deps.authorizationRepository.findPlatformInviteByTokenHash(
            tokenHash,
            tx,
          );
          const reason = !existing
            ? 'TOKEN_NOT_FOUND'
            : existing.revokedAt !== null
              ? 'INVITE_REVOKED'
              : existing.usedAt !== null
                ? 'INVITE_ALREADY_USED'
                : 'INVITE_EXPIRED';

          throw new AuditRejectedError(
            {
              actorUserId: input.actorUserId,
              actorType: 'user',
              action: 'platform.invite.accept.rejected',
              outcome: 'rejected',
              targetType: 'platform_invite',
              targetId: existing?.id ?? null,
              requestId: input.requestId,
              metadata: { reason },
            },
            new ValidationError(INVITE_INVALID_MESSAGE),
          );
        }

        if (consumed.roleKey === 'super_admin') {
          const existingSuperAdmin = await deps.authorizationRepository.findActiveSuperAdmin(tx);
          if (existingSuperAdmin) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actorUserId,
                actorType: 'user',
                action: 'platform.invite.accept.rejected',
                outcome: 'rejected',
                targetType: 'platform_invite',
                targetId: consumed.id,
                requestId: input.requestId,
                metadata: {
                  reason: 'SUPER_ADMIN_ALREADY_EXISTS',
                  existingSuperAdminUserId: existingSuperAdmin.userId,
                },
              },
              new ConflictError(
                'An active super_admin already exists',
                'SUPER_ADMIN_ALREADY_EXISTS',
              ),
            );
          }
        }

        const role = await deps.authorizationRepository.findRoleByKey(consumed.roleKey, tx);
        if (!role) {
          throw new InternalError(`System role ${consumed.roleKey} is not seeded`);
        }

        const assignment = await deps.authorizationRepository.createPlatformRoleAssignment(
          {
            userId: input.actorUserId,
            roleId: role.id,
            roleKey: consumed.roleKey,
            grantedByUserId: consumed.createdByUserId,
            grantedReason: 'Accepted staff invite',
          },
          tx,
        );

        await deps.auditLog.append(
          {
            actorUserId: input.actorUserId,
            actorType: 'user',
            action: 'platform.invite.accepted',
            outcome: 'success',
            targetType: 'platform_invite',
            targetId: consumed.id,
            requestId: input.requestId,
            metadata: {
              email: input.actorEmail,
              roleKey: consumed.roleKey,
              assignmentId: assignment.id,
            },
          },
          tx,
        );

        return {
          assignmentId: assignment.id,
          roleKey: consumed.roleKey,
        };
      }),
    );
  };
}
