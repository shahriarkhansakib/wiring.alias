import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createAuthorizationEngine } from './application/authorization-engine.js';
import type { AuthorizationEnginePort, AuthorizationRepositoryPort } from './domain/ports.js';
import { createDrizzleAuthorizationRepository } from './infrastructure/authorization-repository.js';
import { createDrizzleOrganisationAccessReader } from './infrastructure/organisation-access-repository.js';

export { createAuthorizationEngine } from './application/authorization-engine.js';
export { canManagePlatformRole } from './domain/policies.js';
export type {
  AuthorizationEnginePort,
  AuthorizationRepositoryPort,
  OrganisationAccessReaderPort,
} from './domain/ports.js';
export type {
  AccessContext,
  AuthorizationScope,
  OrganisationAccessRole,
  OrganisationPermission,
  OrganisationScope,
  PlatformInviteRecord,
  PlatformPermission,
  PlatformRoleAssignmentRecord,
  PlatformRoleAssignmentStatus,
  PlatformRoleKey,
  PlatformSecuritySettingsRecord,
  PrincipalType,
  ResolvedAccessState,
  RoleRecord,
} from './domain/types.js';
export {
  createRequireCustomerAccessMiddleware,
  createRequirePlatformPermissionMiddleware,
} from './http/middleware.js';
export { createAccessContextRouter } from './http/routes.js';

export interface AuthzInfrastructure {
  authorizationRepository: AuthorizationRepositoryPort;
  authorizationEngine: AuthorizationEnginePort;
}

export function createAuthzInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
  options?: { defaultRequirePlatformMfa?: boolean; requireEmailVerification?: boolean },
): AuthzInfrastructure {
  const authorizationRepository = createDrizzleAuthorizationRepository(db);
  const organisationAccessReader = createDrizzleOrganisationAccessReader(db);
  const authorizationEngine = createAuthorizationEngine(authorizationRepository, {
    defaultRequirePlatformMfa: options?.defaultRequirePlatformMfa ?? true,
    requireEmailVerification: options?.requireEmailVerification ?? true,
    organisationAccessReader,
  });

  return {
    authorizationRepository,
    authorizationEngine,
  };
}
