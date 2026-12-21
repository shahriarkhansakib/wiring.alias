import type { AuthenticatedIdentity } from '../../authn/index.js';

export type PrincipalType = 'admin' | 'user';

export type PlatformRoleKey = 'super_admin' | 'platform_admin';

export type PlatformPermission = 'platform:status:read' | 'platform:admins:manage';

export type PlatformRoleAssignmentStatus = 'active' | 'revoked';

export interface RoleRecord {
  id: string;
  key: PlatformRoleKey;
  name: string;
  description: string | null;
  scope: 'platform';
  hierarchyRank: number;
  isSystem: boolean;
}

export interface PlatformRoleAssignmentRecord {
  id: string;
  userId: string;
  roleId: string;
  roleKey: PlatformRoleKey;
  status: PlatformRoleAssignmentStatus;
  grantedByUserId: string | null;
  grantedReason: string | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlatformSecuritySettingsRecord {
  id: string;
  requirePlatformMfa: boolean;
  updatedByUserId: string | null;
  updatedAt: Date;
}

export interface PlatformInviteRecord {
  id: string;
  tokenHash: string;
  roleId: string;
  roleKey: PlatformRoleKey;
  expiresAt: Date;
  usedAt: Date | null;
  usedByUserId: string | null;
  revokedAt: Date | null;
  revokedByUserId: string | null;
  createdByUserId: string | null;
  createdAt: Date;
}

export type AuthorizationScope =
  | { kind: 'customer' }
  | { kind: 'platform'; permission: PlatformPermission };

export interface AccessContext {
  principalType: PrincipalType;
  platformRoleKey: PlatformRoleKey | null;
  requirePlatformMfa: boolean;
  mfaRequired: boolean;
  user: AuthenticatedIdentity;
}

export interface ResolvedAccessState {
  accessContext: AccessContext;
  permissions: PlatformPermission[];
}

declare const ORGANISATION_SCOPE_BRAND: unique symbol;

export type OrganisationPermission =
  | 'organisation:read'
  | 'organisation:write'
  | 'organisation:members:read'
  | 'organisation:members:manage'
  | 'organisation:brands:read'
  | 'organisation:brands:write'
  | 'organisation:campaigns:read'
  | 'organisation:campaigns:write'
  | 'organisation:conversations:read'
  | 'organisation:conversations:write'
  | 'organisation:facts:read'
  | 'organisation:facts:write'
  | 'organisation:briefs:read'
  | 'organisation:briefs:write'
  | 'organisation:plans:read'
  | 'organisation:plans:write'
  | 'organisation:creatives:read'
  | 'organisation:creatives:write'
  | 'organisation:publishing:read'
  | 'organisation:publishing:write';

export type OrganisationAccessRole = 'platform_staff' | 'owner' | 'member';

/**
 * Branded capability token proving the caller is authorised to touch `organisationId` for
 * `permission`. Only `authz` can mint one (`mintOrganisationScope` is never exported).
 */
export interface OrganisationScope {
  readonly [ORGANISATION_SCOPE_BRAND]: true;
  readonly organisationId: string;
  readonly actorUserId: string;
  readonly accessRole: OrganisationAccessRole;
  readonly permission: OrganisationPermission;
}
