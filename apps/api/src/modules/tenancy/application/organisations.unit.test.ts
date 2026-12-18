import { describe, expect, it, vi } from 'vitest';
import type { AuditLogEntry, AuditLogPort } from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
} from '../../../shared/errors.js';
import type { RateLimiterPort } from '../../../shared/rate-limit.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type {
  AccessContext,
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationPermission,
  OrganisationScope,
} from '../../authz/index.js';
import type { OrganisationRepositoryPort } from '../domain/ports.js';
import type { OrganisationRecord } from '../domain/types.js';
import { createTenancyUseCases, organisationCreateLockKey } from './organisations.js';

const USER_IDENTITY: AuthenticatedIdentity = {
  userId: '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a01',
  sessionId: '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a02',
  email: 'owner@example.com',
  name: 'Owner User',
  emailVerified: true,
  mfaEnabled: false,
};

const ADMIN_IDENTITY: AuthenticatedIdentity = {
  userId: '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a99',
  sessionId: '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a98',
  email: 'admin@example.com',
  name: 'Admin User',
  emailVerified: true,
  mfaEnabled: true,
};

const ORG_ID = '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a10';
const CREATED_AT = new Date('2026-12-18T10:00:00.000Z');
const UPDATED_AT = new Date('2026-12-18T10:05:00.000Z');

function makeOrg(overrides: Partial<OrganisationRecord> = {}): OrganisationRecord {
  return {
    id: ORG_ID,
    name: 'Kanchan Bake House',
    createdByUserId: USER_IDENTITY.userId,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function makeScope(params: {
  organisationId?: string;
  actorUserId?: string;
  accessRole?: OrganisationAccessRole;
  permission?: OrganisationPermission;
}): OrganisationScope {
  return {
    organisationId: params.organisationId ?? ORG_ID,
    actorUserId: params.actorUserId ?? USER_IDENTITY.userId,
    accessRole: params.accessRole ?? 'owner',
    permission: params.permission ?? 'organisation:read',
  } as OrganisationScope;
}

function createTestDeps() {
  const fakeTx = {} as TransactionContext;
  const auditEntries: AuditLogEntry[] = [];

  const unitOfWork: UnitOfWork = {
    async runInTransaction<T>(fn: (tx: TransactionContext) => Promise<T>): Promise<T> {
      return fn(fakeTx);
    },
    async runWithAdvisoryLock<T>(
      _lockKey: bigint,
      fn: (tx: TransactionContext) => Promise<T>,
    ): Promise<T> {
      return fn(fakeTx);
    },
  };

  const auditLog: AuditLogPort = {
    async append(entry: AuditLogEntry): Promise<void> {
      auditEntries.push(entry);
    },
  };

  const rateLimiter: RateLimiterPort = {
    consume: vi.fn(async () => ({ allowed: true, count: 1, retryAfterSeconds: 0 })),
  };

  const organisationRepository: OrganisationRepositoryPort = {
    create: vi.fn(),
    createWithOwner: vi.fn<OrganisationRepositoryPort['createWithOwner']>(async (input) => ({
      organisation: makeOrg({ name: input.name, createdByUserId: input.createdByUserId }),
      membership: {
        id: '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a20',
        organisationId: ORG_ID,
        userId: input.createdByUserId,
        role: 'owner' as const,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      },
    })),
    countByCreatedByUserId: vi.fn(async () => 0),
    findById: vi.fn(async () => makeOrg()),
    updateName: vi.fn(async (_scope, name) => makeOrg({ name })),
    listByIds: vi.fn<OrganisationRepositoryPort['listByIds']>(async (ids) =>
      ids.map((id, i) => makeOrg({ id, name: `Org ${i + 1}` })),
    ),
  };

  const authorizationEngine: AuthorizationEnginePort = {
    isPlatformMfaRequired: vi.fn(async () => false),
    resolveAccessState: vi.fn(),
    resolveAccessContext: vi.fn(
      async (identity): Promise<AccessContext> => ({
        principalType: identity.userId === ADMIN_IDENTITY.userId ? 'admin' : 'user',
        platformRoleKey: identity.userId === ADMIN_IDENTITY.userId ? 'super_admin' : null,
        requirePlatformMfa: false,
        mfaRequired: false,
        user: identity,
      }),
    ),
    getAccessContext: vi.fn(),
    authorize: vi.fn(),
    requireCustomerAccess: vi.fn(),
    requirePlatformAccess: vi.fn(),
    authorizeOrganisation: vi.fn(async (identity, organisationId, permission) =>
      makeScope({
        organisationId,
        actorUserId: identity.userId,
        accessRole: identity.userId === ADMIN_IDENTITY.userId ? 'platform_staff' : 'owner',
        permission,
      }),
    ),
    findAccessibleOrganisationIds: vi.fn(async () => [ORG_ID]),
  };

  const useCases = createTenancyUseCases({
    unitOfWork,
    organisationRepository,
    authorizationEngine,
    auditLog,
    rateLimiter,
  });

  return {
    useCases,
    auditEntries,
    rateLimiter,
    organisationRepository,
    authorizationEngine,
    unitOfWork,
  };
}

describe('tenancy organisation use cases', () => {
  describe('happy paths', () => {
    it('creates an organisation with owner membership and writes an audit entry', async () => {
      const { useCases, auditEntries, organisationRepository } = createTestDeps();

      const result = await useCases.createOrganisation({
        identity: USER_IDENTITY,
        name: 'Kanchan Bake House',
        requestId: 'req-1',
      });

      expect(result.organisation).toEqual({
        id: ORG_ID,
        name: 'Kanchan Bake House',
        createdByUserId: USER_IDENTITY.userId,
        createdAt: CREATED_AT.toISOString(),
        updatedAt: UPDATED_AT.toISOString(),
      });
      expect(organisationRepository.createWithOwner).toHaveBeenCalledTimes(1);
      expect(auditEntries).toEqual([
        expect.objectContaining({
          actorUserId: USER_IDENTITY.userId,
          actorType: 'user',
          action: 'tenancy.organisation.created',
          outcome: 'success',
          targetType: 'organisation',
          targetId: ORG_ID,
          requestId: 'req-1',
        }),
      ]);
    });

    it('lists accessible organisations with pagination metadata', async () => {
      const { useCases, authorizationEngine, organisationRepository } = createTestDeps();
      vi.mocked(authorizationEngine.findAccessibleOrganisationIds).mockResolvedValueOnce([
        'id-1',
        'id-2',
        'id-3',
      ]);

      const result = await useCases.listOrganisations({
        identity: USER_IDENTITY,
        page: 1,
        limit: 2,
      });

      expect(organisationRepository.listByIds).toHaveBeenCalledWith(['id-1', 'id-2']);
      expect(result.items).toHaveLength(2);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it('gets a single organisation through authorizeOrganisation', async () => {
      const { useCases, authorizationEngine } = createTestDeps();

      const result = await useCases.getOrganisation({
        identity: USER_IDENTITY,
        organisationId: ORG_ID,
      });

      expect(authorizationEngine.authorizeOrganisation).toHaveBeenCalledWith(
        USER_IDENTITY,
        ORG_ID,
        'organisation:read',
      );
      expect(result.organisation.id).toBe(ORG_ID);
    });

    it('renames an organisation as owner and writes an audit entry', async () => {
      const { useCases, auditEntries, organisationRepository } = createTestDeps();

      const result = await useCases.renameOrganisation({
        identity: USER_IDENTITY,
        organisationId: ORG_ID,
        name: 'Kanchan Studio',
        requestId: 'req-2',
      });

      expect(result.organisation.name).toBe('Kanchan Studio');
      expect(organisationRepository.updateName).toHaveBeenCalledTimes(1);
      expect(auditEntries).toEqual([
        expect.objectContaining({
          actorType: 'user',
          action: 'tenancy.organisation.renamed',
          outcome: 'success',
          targetId: ORG_ID,
          metadata: { previousName: 'Kanchan Bake House', name: 'Kanchan Studio' },
        }),
      ]);
    });

    it('allows platform staff to rename an organisation with admin actorType in audit log', async () => {
      const { useCases, auditEntries } = createTestDeps();

      const result = await useCases.renameOrganisation({
        identity: ADMIN_IDENTITY,
        organisationId: ORG_ID,
        name: 'Admin Renamed Org',
        requestId: 'req-3',
      });

      expect(result.organisation.name).toBe('Admin Renamed Org');
      expect(auditEntries[0]).toMatchObject({
        actorUserId: ADMIN_IDENTITY.userId,
        actorType: 'admin',
        action: 'tenancy.organisation.renamed',
        outcome: 'success',
      });
    });
  });

  describe('edge cases', () => {
    it('allows creating the fifth organisation and derives a deterministic lock key', async () => {
      const { useCases, organisationRepository } = createTestDeps();
      vi.mocked(organisationRepository.countByCreatedByUserId).mockResolvedValueOnce(4);

      const result = await useCases.createOrganisation({
        identity: USER_IDENTITY,
        name: 'Fifth Org',
        requestId: null,
      });

      expect(result.organisation.name).toBe('Fifth Org');
      expect(organisationCreateLockKey(USER_IDENTITY.userId)).toBe(
        organisationCreateLockKey(USER_IDENTITY.userId),
      );
    });

    it('handles empty list and out-of-range page without calling listByIds', async () => {
      const { useCases, authorizationEngine, organisationRepository } = createTestDeps();
      vi.mocked(authorizationEngine.findAccessibleOrganisationIds).mockResolvedValueOnce([]);

      const empty = await useCases.listOrganisations({
        identity: USER_IDENTITY,
        page: 1,
        limit: 20,
      });

      expect(empty).toEqual({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
      expect(organisationRepository.listByIds).not.toHaveBeenCalled();

      vi.mocked(authorizationEngine.findAccessibleOrganisationIds).mockResolvedValueOnce(['id-1']);
      const beyond = await useCases.listOrganisations({
        identity: USER_IDENTITY,
        page: 2,
        limit: 20,
      });
      expect(beyond).toEqual({
        items: [],
        pagination: { page: 2, limit: 20, total: 1, totalPages: 1 },
      });
      expect(organisationRepository.listByIds).not.toHaveBeenCalled();
    });

    it('treats renaming to the same name as a noop without calling updateName', async () => {
      const { useCases, auditEntries, organisationRepository } = createTestDeps();

      const result = await useCases.renameOrganisation({
        identity: USER_IDENTITY,
        organisationId: ORG_ID,
        name: 'Kanchan Bake House',
        requestId: 'req-noop',
      });

      expect(result.organisation.name).toBe('Kanchan Bake House');
      expect(organisationRepository.updateName).not.toHaveBeenCalled();
      expect(auditEntries).toEqual([
        expect.objectContaining({
          action: 'tenancy.organisation.renamed',
          outcome: 'noop',
          targetId: ORG_ID,
        }),
      ]);
    });
  });

  describe('error cases', () => {
    it('rejects creating a sixth organisation with ORGANISATION_LIMIT_REACHED and audits it', async () => {
      const { useCases, auditEntries, organisationRepository } = createTestDeps();
      vi.mocked(organisationRepository.countByCreatedByUserId).mockResolvedValueOnce(5);

      await expect(
        useCases.createOrganisation({
          identity: USER_IDENTITY,
          name: 'Sixth Org',
          requestId: 'req-limit',
        }),
      ).rejects.toSatisfy(
        (err: unknown) => err instanceof ConflictError && err.code === 'ORGANISATION_LIMIT_REACHED',
      );

      expect(organisationRepository.createWithOwner).not.toHaveBeenCalled();
      expect(auditEntries).toEqual([
        expect.objectContaining({
          action: 'tenancy.organisation.create.rejected',
          outcome: 'rejected',
          metadata: expect.objectContaining({ reason: 'ORGANISATION_LIMIT_REACHED' }),
        }),
      ]);
    });

    it('rejects organisation creation when rate limited', async () => {
      const { useCases, auditEntries, rateLimiter, organisationRepository } = createTestDeps();
      vi.mocked(rateLimiter.consume).mockResolvedValueOnce({
        allowed: false,
        count: 11,
        retryAfterSeconds: 42,
      });

      await expect(
        useCases.createOrganisation({
          identity: USER_IDENTITY,
          name: 'Rate Limited Org',
          requestId: 'req-rate',
        }),
      ).rejects.toBeInstanceOf(RateLimitError);

      expect(organisationRepository.createWithOwner).not.toHaveBeenCalled();
      expect(auditEntries).toEqual([
        expect.objectContaining({
          action: 'tenancy.organisation.create.rejected',
          outcome: 'rejected',
          metadata: expect.objectContaining({ reason: 'RATE_LIMITED' }),
        }),
      ]);
    });

    it('rejects rename by a non-owner member with ForbiddenError and audits it', async () => {
      const { useCases, auditEntries, authorizationEngine, organisationRepository } =
        createTestDeps();
      vi.mocked(authorizationEngine.authorizeOrganisation).mockResolvedValueOnce(
        makeScope({ accessRole: 'member', permission: 'organisation:write' }),
      );

      await expect(
        useCases.renameOrganisation({
          identity: USER_IDENTITY,
          organisationId: ORG_ID,
          name: 'Member Rename',
          requestId: 'req-member',
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(organisationRepository.updateName).not.toHaveBeenCalled();
      expect(auditEntries).toEqual([
        expect.objectContaining({
          action: 'tenancy.organisation.rename.rejected',
          outcome: 'rejected',
          targetId: ORG_ID,
          metadata: { reason: 'INSUFFICIENT_ORGANISATION_ROLE', accessRole: 'member' },
        }),
      ]);
    });

    it('throws NotFoundError when getOrganisation or renameOrganisation finds no record', async () => {
      const { useCases, organisationRepository } = createTestDeps();
      vi.mocked(organisationRepository.findById).mockResolvedValue(null);

      await expect(
        useCases.getOrganisation({ identity: USER_IDENTITY, organisationId: ORG_ID }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        useCases.renameOrganisation({
          identity: USER_IDENTITY,
          organisationId: ORG_ID,
          name: 'Missing Org',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
