import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationRepositoryPort, OrganisationAccessReaderPort } from '../domain/ports.js';
import type {
  PlatformPermission,
  PlatformRoleAssignmentRecord,
  PlatformSecuritySettingsRecord,
} from '../domain/types.js';
import { createAuthorizationEngine } from './authorization-engine.js';

function createStubRepository(options: {
  assignment: PlatformRoleAssignmentRecord | null;
  permissions?: PlatformPermission[];
  securitySettings?: PlatformSecuritySettingsRecord | null;
}): AuthorizationRepositoryPort {
  return {
    async findRoleByKey() {
      return null;
    },
    async findRolePermissions() {
      return options.permissions ?? ['platform:status:read', 'platform:admins:manage'];
    },
    async findActivePlatformAssignmentByUserId() {
      return options.assignment;
    },
    async findActiveSuperAdmin() {
      return options.assignment;
    },
    async listPlatformAssignments() {
      return options.assignment ? [options.assignment] : [];
    },
    async countActivePlatformAdmins() {
      return options.assignment ? 1 : 0;
    },
    async createPlatformRoleAssignment() {
      throw new Error('Not implemented in unit stub');
    },
    async findPlatformSecuritySettings() {
      return options.securitySettings ?? null;
    },
    async upsertPlatformSecuritySettings() {
      throw new Error('Not implemented in unit stub');
    },
    async createPlatformInvite() {
      throw new Error('Not implemented in unit stub');
    },
    async listPlatformInvites() {
      return [];
    },
    async findPlatformInviteById() {
      return null;
    },
    async findPlatformInviteByTokenHash() {
      return null;
    },
    async consumePlatformInvite() {
      return null;
    },
    async revokePlatformInvite() {
      return null;
    },
  };
}

function createStubOrganisationReader(options: {
  existingOrgIds?: string[];
  memberships?: Record<string, 'owner' | 'member'>;
}): OrganisationAccessReaderPort {
  const existing = new Set(options.existingOrgIds ?? []);
  const memberships = options.memberships ?? {};
  return {
    async organisationExists(organisationId: string) {
      return existing.has(organisationId);
    },
    async findMembershipRole(organisationId: string) {
      return memberships[organisationId] ?? null;
    },
    async listAllOrganisationIds() {
      return Array.from(existing);
    },
    async listMemberOrganisationIds() {
      return Object.keys(memberships);
    },
  };
}

const adminIdentityNoMfa: AuthenticatedIdentity = {
  userId: '01950000-0000-7000-8000-000000000001',
  sessionId: '01950000-0000-7000-8000-000000000002',
  email: 'admin@example.com',
  name: 'Admin User',
  emailVerified: true,
  mfaEnabled: false,
};

const adminAssignment: PlatformRoleAssignmentRecord = {
  id: '01950000-0000-7000-8000-000000000010',
  userId: adminIdentityNoMfa.userId,
  roleId: '01950000-0000-7000-8000-000000000020',
  roleKey: 'super_admin',
  status: 'active',
  grantedByUserId: null,
  grantedReason: null,
  revokedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('AuthorizationEngine platform 2FA policy', () => {
  it('defaults to OFF when defaultRequirePlatformMfa=false (development) and no DB row exists', async () => {
    const engine = createAuthorizationEngine(
      createStubRepository({ assignment: adminAssignment }),
      {
        defaultRequirePlatformMfa: false,
      },
    );

    expect(await engine.isPlatformMfaRequired()).toBe(false);

    const context = await engine.resolveAccessContext(adminIdentityNoMfa);
    expect(context.requirePlatformMfa).toBe(false);
    expect(context.mfaRequired).toBe(false);

    await expect(
      engine.authorize(adminIdentityNoMfa, {
        kind: 'platform',
        permission: 'platform:status:read',
      }),
    ).resolves.toMatchObject({
      accessContext: {
        principalType: 'admin',
        requirePlatformMfa: false,
        mfaRequired: false,
      },
    });
  });

  it('defaults to ON when defaultRequirePlatformMfa=true (production/test) and no DB row exists', async () => {
    const engine = createAuthorizationEngine(
      createStubRepository({ assignment: adminAssignment }),
      {
        defaultRequirePlatformMfa: true,
      },
    );

    expect(await engine.isPlatformMfaRequired()).toBe(true);

    const context = await engine.resolveAccessContext(adminIdentityNoMfa);
    expect(context.requirePlatformMfa).toBe(true);
    expect(context.mfaRequired).toBe(true);

    try {
      await engine.authorize(adminIdentityNoMfa, {
        kind: 'platform',
        permission: 'platform:status:read',
      });
      expect.unreachable('Expected ForbiddenError');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenError);
      expect((error as ForbiddenError).code).toBe('PLATFORM_MFA_REQUIRED');
    }
  });

  it('lets persisted DB settings override the environment default in both directions', async () => {
    const devOverriddenOn = createAuthorizationEngine(
      createStubRepository({
        assignment: adminAssignment,
        securitySettings: {
          id: 'default',
          requirePlatformMfa: true,
          updatedByUserId: adminIdentityNoMfa.userId,
          updatedAt: new Date(),
        },
      }),
      { defaultRequirePlatformMfa: false },
    );
    expect(await devOverriddenOn.isPlatformMfaRequired()).toBe(true);
    expect((await devOverriddenOn.resolveAccessContext(adminIdentityNoMfa)).mfaRequired).toBe(true);

    const prodOverriddenOff = createAuthorizationEngine(
      createStubRepository({
        assignment: adminAssignment,
        securitySettings: {
          id: 'default',
          requirePlatformMfa: false,
          updatedByUserId: adminIdentityNoMfa.userId,
          updatedAt: new Date(),
        },
      }),
      { defaultRequirePlatformMfa: true },
    );
    expect(await prodOverriddenOff.isPlatformMfaRequired()).toBe(false);
    expect((await prodOverriddenOff.resolveAccessContext(adminIdentityNoMfa)).mfaRequired).toBe(
      false,
    );
    await expect(
      prodOverriddenOff.authorize(adminIdentityNoMfa, {
        kind: 'platform',
        permission: 'platform:status:read',
      }),
    ).resolves.toBeDefined();
  });

  it('always computes mfaRequired=false for regular customer users even when policy is ON', async () => {
    const engine = createAuthorizationEngine(createStubRepository({ assignment: null }), {
      defaultRequirePlatformMfa: true,
    });

    const context = await engine.resolveAccessContext(adminIdentityNoMfa);
    expect(context.principalType).toBe('user');
    expect(context.requirePlatformMfa).toBe(true);
    expect(context.mfaRequired).toBe(false);
  });

  it('enforces email verification when requireEmailVerification is true and skips it when false', async () => {
    const unverifiedAdmin: AuthenticatedIdentity = {
      ...adminIdentityNoMfa,
      emailVerified: false,
      mfaEnabled: true,
    };

    const strictEngine = createAuthorizationEngine(
      createStubRepository({ assignment: adminAssignment }),
      { defaultRequirePlatformMfa: true, requireEmailVerification: true },
    );
    await expect(
      strictEngine.authorize(unverifiedAdmin, {
        kind: 'platform',
        permission: 'platform:status:read',
      }),
    ).rejects.toMatchObject({ code: 'USER_NOT_VERIFIED' });

    const relaxedEngine = createAuthorizationEngine(
      createStubRepository({ assignment: adminAssignment }),
      { defaultRequirePlatformMfa: true, requireEmailVerification: false },
    );
    await expect(
      relaxedEngine.authorize(unverifiedAdmin, {
        kind: 'platform',
        permission: 'platform:status:read',
      }),
    ).resolves.toMatchObject({
      accessContext: {
        principalType: 'admin',
        platformRoleKey: 'super_admin',
      },
    });
  });
});

describe('AuthorizationEngine organisation access', () => {
  const ORG_A_ID = '01950000-0000-7000-8000-000000000101';
  const ORG_B_ID = '01950000-0000-7000-8000-000000000102';
  const MISSING_ORG_ID = '01950000-0000-7000-8000-000000000999';

  const clientIdentity: AuthenticatedIdentity = {
    userId: '01950000-0000-7000-8000-000000000050',
    sessionId: '01950000-0000-7000-8000-000000000051',
    email: 'client@example.com',
    name: 'Client User',
    emailVerified: true,
    mfaEnabled: false,
  };

  describe('happy paths', () => {
    it('grants platform staff access to all existing organisations', async () => {
      const engine = createAuthorizationEngine(
        createStubRepository({ assignment: adminAssignment }),
        {
          defaultRequirePlatformMfa: false,
          organisationAccessReader: createStubOrganisationReader({
            existingOrgIds: [ORG_A_ID, ORG_B_ID],
          }),
        },
      );

      const scope = await engine.authorizeOrganisation(
        adminIdentityNoMfa,
        ORG_B_ID,
        'organisation:read',
      );
      expect(scope.organisationId).toBe(ORG_B_ID);
      expect(scope.accessRole).toBe('platform_staff');
      expect(await engine.findAccessibleOrganisationIds(adminIdentityNoMfa)).toEqual([
        ORG_A_ID,
        ORG_B_ID,
      ]);
    });

    it('grants client access only to organisations where they are a member', async () => {
      const engine = createAuthorizationEngine(createStubRepository({ assignment: null }), {
        defaultRequirePlatformMfa: true,
        organisationAccessReader: createStubOrganisationReader({
          existingOrgIds: [ORG_A_ID, ORG_B_ID],
          memberships: { [ORG_A_ID]: 'owner' },
        }),
      });

      const scope = await engine.authorizeOrganisation(
        clientIdentity,
        ORG_A_ID,
        'organisation:write',
      );
      expect(scope.organisationId).toBe(ORG_A_ID);
      expect(scope.accessRole).toBe('owner');
      expect(await engine.findAccessibleOrganisationIds(clientIdentity)).toEqual([ORG_A_ID]);
    });
  });

  describe('edge cases', () => {
    it('preserves platform_staff access when a user is both staff and a member', async () => {
      const engine = createAuthorizationEngine(
        createStubRepository({ assignment: adminAssignment }),
        {
          defaultRequirePlatformMfa: false,
          organisationAccessReader: createStubOrganisationReader({
            existingOrgIds: [ORG_A_ID, ORG_B_ID],
            memberships: { [ORG_A_ID]: 'member' },
          }),
        },
      );

      const scope = await engine.authorizeOrganisation(
        adminIdentityNoMfa,
        ORG_A_ID,
        'organisation:read',
      );
      expect(scope.accessRole).toBe('platform_staff');
      expect(await engine.findAccessibleOrganisationIds(adminIdentityNoMfa)).toEqual([
        ORG_A_ID,
        ORG_B_ID,
      ]);
    });

    it('never reads the platform settings for a client', async () => {
      const repository = createStubRepository({ assignment: null });
      const findSettings = vi.spyOn(repository, 'findPlatformSecuritySettings');
      const engine = createAuthorizationEngine(repository, {
        defaultRequirePlatformMfa: true,
        organisationAccessReader: createStubOrganisationReader({
          existingOrgIds: [ORG_A_ID],
          memberships: { [ORG_A_ID]: 'owner' },
        }),
      });

      await engine.authorizeOrganisation(clientIdentity, ORG_A_ID, 'organisation:read');
      await engine.findAccessibleOrganisationIds(clientIdentity);

      expect(findSettings).not.toHaveBeenCalled();
    });
  });

  describe('error cases', () => {
    it.each([
      ['PLATFORM_MFA_REQUIRED', { mfaEnabled: false, emailVerified: true }],
      ['USER_NOT_VERIFIED', { mfaEnabled: true, emailVerified: false }],
    ])('answers %s on platform and organisation routes alike', async (code, state) => {
      const engine = createAuthorizationEngine(
        createStubRepository({ assignment: adminAssignment }),
        {
          defaultRequirePlatformMfa: true,
          requireEmailVerification: true,
          // Being a member as well does not lift the staff requirements.
          organisationAccessReader: createStubOrganisationReader({
            existingOrgIds: [ORG_A_ID],
            memberships: { [ORG_A_ID]: 'owner' },
          }),
        },
      );
      const staff = { ...adminIdentityNoMfa, ...state };

      await expect(
        engine.requirePlatformAccess(staff, 'platform:status:read'),
      ).rejects.toMatchObject({ code });
      for (const organisationId of [ORG_A_ID, MISSING_ORG_ID]) {
        await expect(
          engine.authorizeOrganisation(staff, organisationId, 'organisation:read'),
        ).rejects.toMatchObject({ code });
      }
      await expect(engine.findAccessibleOrganisationIds(staff)).rejects.toMatchObject({ code });
    });

    it('throws NotFoundError (404) when a client accesses an unowned organisation or staff accesses a missing one', async () => {
      const clientEngine = createAuthorizationEngine(createStubRepository({ assignment: null }), {
        defaultRequirePlatformMfa: true,
        organisationAccessReader: createStubOrganisationReader({
          existingOrgIds: [ORG_A_ID, ORG_B_ID],
          memberships: { [ORG_A_ID]: 'owner' },
        }),
      });

      await expect(
        clientEngine.authorizeOrganisation(clientIdentity, ORG_B_ID, 'organisation:read'),
      ).rejects.toBeInstanceOf(NotFoundError);

      const staffEngine = createAuthorizationEngine(
        createStubRepository({ assignment: adminAssignment }),
        {
          defaultRequirePlatformMfa: false,
          organisationAccessReader: createStubOrganisationReader({
            existingOrgIds: [ORG_A_ID],
          }),
        },
      );

      await expect(
        staffEngine.authorizeOrganisation(adminIdentityNoMfa, MISSING_ORG_ID, 'organisation:read'),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws ValidationError (400) for malformed organisation ids', async () => {
      const engine = createAuthorizationEngine(createStubRepository({ assignment: null }), {
        defaultRequirePlatformMfa: true,
        organisationAccessReader: createStubOrganisationReader({ existingOrgIds: [ORG_A_ID] }),
      });

      await expect(
        engine.authorizeOrganisation(clientIdentity, 'not-a-uuid', 'organisation:read'),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });
});
