import { ForbiddenError } from '../../../shared/errors.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type {
  AccessContext,
  OrganisationAccessRole,
  OrganisationPermission,
  OrganisationScope,
  PlatformPermission,
  PlatformRoleAssignmentRecord,
  PlatformRoleKey,
  ResolvedAccessState,
} from './types.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Internal factory for `OrganisationScope`. Never re-export from `modules/authz/index.ts` so
 * callers outside `authz` cannot forge a scope without calling `authorizeOrganisation`.
 */
export function mintOrganisationScope(params: {
  organisationId: string;
  actorUserId: string;
  accessRole: OrganisationAccessRole;
  permission: OrganisationPermission;
}): OrganisationScope {
  return params as OrganisationScope;
}

export const PLATFORM_ROLE_HIERARCHY: Record<PlatformRoleKey, number> = {
  super_admin: 100,
  platform_admin: 50,
};

export function resolveAccessContext(
  identity: AuthenticatedIdentity,
  assignment: PlatformRoleAssignmentRecord | null,
  requirePlatformMfa: boolean,
): AccessContext {
  if (assignment?.status !== 'active') {
    return {
      principalType: 'user',
      platformRoleKey: null,
      requirePlatformMfa,
      mfaRequired: false,
      user: identity,
    };
  }

  return {
    principalType: 'admin',
    platformRoleKey: assignment.roleKey,
    requirePlatformMfa,
    mfaRequired: requirePlatformMfa && !identity.mfaEnabled,
    user: identity,
  };
}

export function assertCustomerAccess(context: AccessContext): void {
  if (context.principalType === 'admin') {
    throw new ForbiddenError(
      'Platform administrators cannot access customer workspace resources',
      'PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED',
    );
  }
}

/**
 * The rules every staff member must meet before acting as staff: an active role, a verified email
 * and 2FA when the platform policy asks for it. Platform and organisation routes both use it, so
 * they always give the same answer.
 */
export function assertStaffRequirements(
  accessContext: AccessContext,
  options?: { requireEmailVerification?: boolean },
): void {
  if (accessContext.principalType !== 'admin' || !accessContext.platformRoleKey) {
    throw new ForbiddenError('Platform administrator access required');
  }

  const requireEmailVerification = options?.requireEmailVerification ?? true;
  if (requireEmailVerification && !accessContext.user.emailVerified) {
    throw new ForbiddenError(
      'Verified email address is required for platform administration',
      'USER_NOT_VERIFIED',
    );
  }

  if (accessContext.requirePlatformMfa && !accessContext.user.mfaEnabled) {
    throw new ForbiddenError(
      'Multi-factor authentication enrollment is required for platform administration',
      'PLATFORM_MFA_REQUIRED',
    );
  }
}

export function assertPlatformAccess(
  state: ResolvedAccessState,
  requiredPermission: PlatformPermission,
  options?: { requireEmailVerification?: boolean },
): void {
  assertStaffRequirements(state.accessContext, options);

  if (!state.permissions.includes(requiredPermission)) {
    throw new ForbiddenError(`Missing required platform permission: ${requiredPermission}`);
  }
}

export function canManagePlatformRole(
  actorRoleKey: PlatformRoleKey,
  targetRoleKey: PlatformRoleKey,
): boolean {
  return PLATFORM_ROLE_HIERARCHY[actorRoleKey] > PLATFORM_ROLE_HIERARCHY[targetRoleKey];
}
