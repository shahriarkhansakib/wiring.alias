import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type {
  AccessContext,
  AuthorizationScope,
  OrganisationPermission,
  OrganisationScope,
  PlatformInviteRecord,
  PlatformPermission,
  PlatformRoleAssignmentRecord,
  PlatformRoleKey,
  PlatformSecuritySettingsRecord,
  ResolvedAccessState,
  RoleRecord,
} from './types.js';

export interface CreatePlatformRoleAssignmentInput {
  userId: string;
  roleId: string;
  roleKey: PlatformRoleKey;
  grantedByUserId: string | null;
  grantedReason: string | null;
}

export interface UpsertPlatformSecuritySettingsInput {
  requirePlatformMfa: boolean;
  updatedByUserId: string | null;
}

export interface CreatePlatformInviteInput {
  tokenHash: string;
  roleId: string;
  roleKey: PlatformRoleKey;
  expiresAt: Date;
  createdByUserId: string | null;
}

export interface AuthorizationRepositoryPort {
  findRoleByKey(roleKey: PlatformRoleKey, tx?: TransactionContext): Promise<RoleRecord | null>;
  findRolePermissions(roleId: string, tx?: TransactionContext): Promise<PlatformPermission[]>;
  findActivePlatformAssignmentByUserId(
    userId: string,
    tx?: TransactionContext,
  ): Promise<PlatformRoleAssignmentRecord | null>;
  findActiveSuperAdmin(tx?: TransactionContext): Promise<PlatformRoleAssignmentRecord | null>;
  listPlatformAssignments(tx?: TransactionContext): Promise<PlatformRoleAssignmentRecord[]>;
  countActivePlatformAdmins(tx?: TransactionContext): Promise<number>;
  createPlatformRoleAssignment(
    input: CreatePlatformRoleAssignmentInput,
    tx?: TransactionContext,
  ): Promise<PlatformRoleAssignmentRecord>;
  findPlatformSecuritySettings(
    tx?: TransactionContext,
  ): Promise<PlatformSecuritySettingsRecord | null>;
  upsertPlatformSecuritySettings(
    input: UpsertPlatformSecuritySettingsInput,
    tx?: TransactionContext,
  ): Promise<PlatformSecuritySettingsRecord>;
  createPlatformInvite(
    input: CreatePlatformInviteInput,
    tx?: TransactionContext,
  ): Promise<PlatformInviteRecord>;
  listPlatformInvites(tx?: TransactionContext): Promise<PlatformInviteRecord[]>;
  findPlatformInviteById(id: string, tx?: TransactionContext): Promise<PlatformInviteRecord | null>;
  findPlatformInviteByTokenHash(
    tokenHash: string,
    tx?: TransactionContext,
  ): Promise<PlatformInviteRecord | null>;
  consumePlatformInvite(
    input: { tokenHash: string; usedByUserId: string; now: Date },
    tx?: TransactionContext,
  ): Promise<PlatformInviteRecord | null>;
  revokePlatformInvite(
    input: { id: string; revokedByUserId: string; now: Date },
    tx?: TransactionContext,
  ): Promise<PlatformInviteRecord | null>;
}

export interface OrganisationAccessReaderPort {
  organisationExists(organisationId: string, tx?: TransactionContext): Promise<boolean>;
  findMembershipRole(
    organisationId: string,
    userId: string,
    tx?: TransactionContext,
  ): Promise<'owner' | 'member' | null>;
  listAllOrganisationIds(tx?: TransactionContext): Promise<string[]>;
  listMemberOrganisationIds(userId: string, tx?: TransactionContext): Promise<string[]>;
}

export interface AuthorizationEnginePort {
  isPlatformMfaRequired(tx?: TransactionContext): Promise<boolean>;
  resolveAccessState(identity: AuthenticatedIdentity): Promise<ResolvedAccessState>;
  resolveAccessContext(identity: AuthenticatedIdentity): Promise<AccessContext>;
  getAccessContext(identity: AuthenticatedIdentity): Promise<AccessContext>;
  authorize(
    identity: AuthenticatedIdentity,
    scope: AuthorizationScope,
  ): Promise<ResolvedAccessState>;
  requireCustomerAccess(identity: AuthenticatedIdentity): Promise<AccessContext>;
  requirePlatformAccess(
    identity: AuthenticatedIdentity,
    requiredPermission: PlatformPermission,
  ): Promise<ResolvedAccessState>;
  authorizeOrganisation(
    identity: AuthenticatedIdentity,
    organisationId: string,
    permission: OrganisationPermission,
    tx?: TransactionContext,
  ): Promise<OrganisationScope>;
  findAccessibleOrganisationIds(
    identity: AuthenticatedIdentity,
    tx?: TransactionContext,
  ): Promise<string[]>;
}
