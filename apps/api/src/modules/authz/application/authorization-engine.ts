import { InternalError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import {
  assertCustomerAccess,
  assertPlatformAccess,
  assertStaffRequirements,
  isValidUuid,
  mintOrganisationScope,
  resolveAccessContext,
} from '../domain/policies.js';
import type {
  AuthorizationEnginePort,
  AuthorizationRepositoryPort,
  OrganisationAccessReaderPort,
} from '../domain/ports.js';
import type {
  AccessContext,
  AuthorizationScope,
  OrganisationPermission,
  OrganisationScope,
  PlatformPermission,
  ResolvedAccessState,
} from '../domain/types.js';

export interface AuthorizationEngineOptions {
  defaultRequirePlatformMfa: boolean;
  requireEmailVerification?: boolean;
  organisationAccessReader?: OrganisationAccessReaderPort;
}

export function createAuthorizationEngine(
  repository: AuthorizationRepositoryPort,
  options: AuthorizationEngineOptions,
): AuthorizationEnginePort {
  async function isPlatformMfaRequired(tx?: TransactionContext): Promise<boolean> {
    const settings = await repository.findPlatformSecuritySettings(tx);
    return settings ? settings.requirePlatformMfa : options.defaultRequirePlatformMfa;
  }

  async function resolveAccessState(identity: AuthenticatedIdentity): Promise<ResolvedAccessState> {
    const [assignment, requirePlatformMfa] = await Promise.all([
      repository.findActivePlatformAssignmentByUserId(identity.userId),
      isPlatformMfaRequired(),
    ]);
    const accessContext = resolveAccessContext(identity, assignment, requirePlatformMfa);

    if (assignment?.status !== 'active') {
      return {
        accessContext,
        permissions: [],
      };
    }

    const permissions = await repository.findRolePermissions(assignment.roleId);
    return {
      accessContext,
      permissions,
    };
  }

  async function resolveContext(identity: AuthenticatedIdentity): Promise<AccessContext> {
    const state = await resolveAccessState(identity);
    return state.accessContext;
  }

  async function authorize(
    identity: AuthenticatedIdentity,
    scope: AuthorizationScope,
  ): Promise<ResolvedAccessState> {
    if (scope.kind === 'customer') {
      const state = await resolveAccessState(identity);
      assertCustomerAccess(state.accessContext);
      return state;
    }

    const [assignment, requirePlatformMfa] = await Promise.all([
      repository.findActivePlatformAssignmentByUserId(identity.userId),
      isPlatformMfaRequired(),
    ]);
    const accessContext = resolveAccessContext(identity, assignment, requirePlatformMfa);
    const permissions =
      assignment?.status === 'active'
        ? await repository.findRolePermissions(assignment.roleId)
        : [];

    const state: ResolvedAccessState = {
      accessContext,
      permissions,
    };
    assertPlatformAccess(state, scope.permission, {
      requireEmailVerification: options.requireEmailVerification,
    });
    return state;
  }

  /**
   * Does this user act as staff on organisation routes? Returns `false` for clients and throws
   * when a staff member does not meet the staff requirements. Clients cost no extra query.
   */
  async function isPermittedStaff(
    identity: AuthenticatedIdentity,
    tx?: TransactionContext,
  ): Promise<boolean> {
    const assignment = await repository.findActivePlatformAssignmentByUserId(identity.userId, tx);
    if (assignment?.status !== 'active') return false;

    const requirePlatformMfa = await isPlatformMfaRequired(tx);
    assertStaffRequirements(resolveAccessContext(identity, assignment, requirePlatformMfa), {
      requireEmailVerification: options.requireEmailVerification,
    });
    return true;
  }

  return {
    isPlatformMfaRequired,
    resolveAccessState,
    resolveAccessContext: resolveContext,
    getAccessContext: resolveContext,
    authorize,

    async requireCustomerAccess(identity: AuthenticatedIdentity): Promise<AccessContext> {
      const state = await authorize(identity, { kind: 'customer' });
      return state.accessContext;
    },

    async requirePlatformAccess(
      identity: AuthenticatedIdentity,
      requiredPermission: PlatformPermission,
    ): Promise<ResolvedAccessState> {
      return authorize(identity, { kind: 'platform', permission: requiredPermission });
    },

    async authorizeOrganisation(
      identity: AuthenticatedIdentity,
      organisationId: string,
      permission: OrganisationPermission,
      tx?: TransactionContext,
    ): Promise<OrganisationScope> {
      if (!isValidUuid(organisationId)) {
        throw new ValidationError('Invalid organisation id');
      }

      const reader = options.organisationAccessReader;
      if (!reader) {
        throw new InternalError('Organisation access reader is not configured');
      }

      if (await isPermittedStaff(identity, tx)) {
        const exists = await reader.organisationExists(organisationId, tx);
        if (!exists) {
          throw new NotFoundError('Organisation not found');
        }
        return mintOrganisationScope({
          organisationId,
          actorUserId: identity.userId,
          accessRole: 'platform_staff',
          permission,
        });
      }

      const role = await reader.findMembershipRole(organisationId, identity.userId, tx);
      if (!role) {
        // Return 404 rather than 403 so callers cannot probe whether an organisation exists.
        throw new NotFoundError('Organisation not found');
      }

      return mintOrganisationScope({
        organisationId,
        actorUserId: identity.userId,
        accessRole: role,
        permission,
      });
    },

    async findAccessibleOrganisationIds(
      identity: AuthenticatedIdentity,
      tx?: TransactionContext,
    ): Promise<string[]> {
      const reader = options.organisationAccessReader;
      if (!reader) {
        throw new InternalError('Organisation access reader is not configured');
      }

      if (await isPermittedStaff(identity, tx)) {
        return reader.listAllOrganisationIds(tx);
      }

      return reader.listMemberOrganisationIds(identity.userId, tx);
    },
  };
}
