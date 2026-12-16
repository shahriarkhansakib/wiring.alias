import type { AuditLogPort } from '../../shared/audit.js';
import type { TransactionContext, UnitOfWork } from '../../shared/unit-of-work.js';
import type { AuthUserLookupPort } from '../authn/index.js';
import type { AuthorizationRepositoryPort } from '../authz/index.js';
import { createBootstrapSuperAdminUseCase } from './application/bootstrap-super-admin.js';
import { createGetPlatformStatusUseCase } from './application/get-platform-status.js';
import { createListPlatformAdminsUseCase } from './application/list-platform-admins.js';
import { createProvisionPlatformAdminUseCase } from './application/provision-platform-admin.js';
import {
  createAcceptStaffInviteUseCase,
  createCreateStaffInviteUseCase,
  createListStaffInvitesUseCase,
  createPreviewStaffInviteUseCase,
  createRevokeStaffInviteUseCase,
} from './application/staff-invites.js';
import { createUpdatePlatformSecuritySettingsUseCase } from './application/update-platform-security-settings.js';

export type {
  AcceptStaffInviteInput,
  AcceptStaffInviteResult,
  BootstrapSuperAdminResult,
  CreateStaffInviteInput,
  CreateStaffInviteResult,
  PlatformAdminRosterItem,
  PlatformInviteSummary,
  PlatformInviteUserSummary,
  PlatformSecuritySettingsResult,
  PlatformStatusSummary,
  PreviewStaffInviteInput,
  PreviewStaffInviteResult,
  ProvisionPlatformAdminInput,
  RevokeStaffInviteInput,
  UpdatePlatformSecuritySettingsInput,
} from './domain/types.js';
export { createPlatformAdminRouter } from './http/routes.js';

export interface PlatformAdminUseCasesDeps {
  unitOfWork: UnitOfWork;
  authorizationRepository: AuthorizationRepositoryPort;
  authUserLookup: AuthUserLookupPort;
  auditLog: AuditLogPort;
  isPlatformMfaRequired: (tx?: TransactionContext) => Promise<boolean>;
  requireEmailVerification?: boolean;
}

export type PlatformAdminUseCases = ReturnType<typeof createPlatformAdminUseCases>;

/** Builds the module's use cases. No HTTP: the router is built separately from these. */
export function createPlatformAdminUseCases(deps: PlatformAdminUseCasesDeps) {
  return {
    getPlatformStatus: createGetPlatformStatusUseCase({
      authorizationRepository: deps.authorizationRepository,
      isPlatformMfaRequired: deps.isPlatformMfaRequired,
    }),
    listPlatformAdmins: createListPlatformAdminsUseCase({
      authorizationRepository: deps.authorizationRepository,
      authUserLookup: deps.authUserLookup,
    }),
    provisionPlatformAdmin: createProvisionPlatformAdminUseCase({
      unitOfWork: deps.unitOfWork,
      authorizationRepository: deps.authorizationRepository,
      authUserLookup: deps.authUserLookup,
      auditLog: deps.auditLog,
      requireEmailVerification: deps.requireEmailVerification,
    }),
    bootstrapSuperAdmin: createBootstrapSuperAdminUseCase({
      unitOfWork: deps.unitOfWork,
      authorizationRepository: deps.authorizationRepository,
      authUserLookup: deps.authUserLookup,
      auditLog: deps.auditLog,
      requireEmailVerification: deps.requireEmailVerification,
    }),
    updatePlatformSecuritySettings: createUpdatePlatformSecuritySettingsUseCase({
      unitOfWork: deps.unitOfWork,
      authorizationRepository: deps.authorizationRepository,
      auditLog: deps.auditLog,
      isPlatformMfaRequired: deps.isPlatformMfaRequired,
    }),
    createStaffInvite: createCreateStaffInviteUseCase({
      unitOfWork: deps.unitOfWork,
      authorizationRepository: deps.authorizationRepository,
      authUserLookup: deps.authUserLookup,
      auditLog: deps.auditLog,
    }),
    listStaffInvites: createListStaffInvitesUseCase({
      authorizationRepository: deps.authorizationRepository,
      authUserLookup: deps.authUserLookup,
    }),
    revokeStaffInvite: createRevokeStaffInviteUseCase({
      unitOfWork: deps.unitOfWork,
      authorizationRepository: deps.authorizationRepository,
      authUserLookup: deps.authUserLookup,
      auditLog: deps.auditLog,
    }),
    previewStaffInvite: createPreviewStaffInviteUseCase({
      authorizationRepository: deps.authorizationRepository,
    }),
    acceptStaffInvite: createAcceptStaffInviteUseCase({
      unitOfWork: deps.unitOfWork,
      authorizationRepository: deps.authorizationRepository,
      auditLog: deps.auditLog,
      requireEmailVerification: deps.requireEmailVerification,
    }),
  };
}
