import { describe, expect, it, vi } from 'vitest';
import type { AuditLogPort } from '../../../shared/audit.js';
import { NotFoundError } from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import type { CampaignRepositoryPort } from '../domain/ports.js';
import type { CampaignRecord } from '../domain/types.js';
import { createCampaignsUseCases } from './use-cases.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const USER_ID = '01955e6a-0000-7000-8000-000000000020';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000030';
const NOW = new Date('2026-12-18T10:00:00.000Z');

const actor: AuthenticatedIdentity = {
  userId: USER_ID,
  sessionId: '01955e6a-0000-7000-8000-000000000099',
  email: 'owner@example.com',
  name: 'Owner',
  emailVerified: true,
  mfaEnabled: false,
};

function makeScope(accessRole: 'owner' | 'member' | 'platform_staff' = 'owner'): OrganisationScope {
  return {
    organisationId: ORG_ID,
    actorUserId: USER_ID,
    accessRole,
    permission: 'organisation:campaigns:write',
  } as unknown as OrganisationScope;
}

function makeRecord(overrides: Partial<CampaignRecord> = {}): CampaignRecord {
  return {
    id: CAMPAIGN_ID,
    organisationId: ORG_ID,
    number: 1,
    name: 'Winter Campaign',
    stage: 'brief',
    startedAt: NOW,
    createdByUserId: USER_ID,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function createHarness(options: { accessRole?: 'owner' | 'member' | 'platform_staff' } = {}) {
  const fakeTx = {} as TransactionContext;
  const unitOfWork: UnitOfWork = {
    async runInTransaction(fn) {
      return fn(fakeTx);
    },
    async runWithAdvisoryLock(_key, fn) {
      return fn(fakeTx);
    },
  };

  const scope = makeScope(options.accessRole);
  const authorizationEngine = {
    authorizeOrganisation: vi.fn().mockResolvedValue(scope),
  } as unknown as AuthorizationEnginePort;

  const campaignRepository: CampaignRepositoryPort = {
    createNext: vi.fn().mockResolvedValue(makeRecord()),
    list: vi.fn().mockResolvedValue({ items: [makeRecord()], total: 1 }),
    findById: vi.fn().mockResolvedValue(makeRecord()),
    updateName: vi.fn().mockResolvedValue(makeRecord({ name: 'Renamed Campaign' })),
    updateStage: vi.fn().mockResolvedValue(makeRecord({ stage: 'plan' })),
  };

  const auditLog: AuditLogPort = {
    append: vi.fn().mockResolvedValue(undefined),
  };

  const useCases = createCampaignsUseCases({
    unitOfWork,
    authorizationEngine,
    campaignRepository,
    auditLog,
  });

  return { useCases, authorizationEngine, campaignRepository, auditLog, fakeTx, scope };
}

describe('campaigns use cases', () => {
  describe('happy paths', () => {
    it('creates a blank campaign at stage brief, maps step, and writes an audit entry', async () => {
      const { useCases, authorizationEngine, campaignRepository, auditLog, fakeTx, scope } =
        createHarness();

      const dto = await useCases.createCampaign({
        actor,
        organisationId: ORG_ID,
        name: '  Winter Campaign  ',
        requestId: 'req-1',
      });

      expect(authorizationEngine.authorizeOrganisation).toHaveBeenCalledWith(
        actor,
        ORG_ID,
        'organisation:campaigns:write',
        fakeTx,
      );
      expect(campaignRepository.createNext).toHaveBeenCalledWith(
        scope,
        { name: 'Winter Campaign', stage: 'brief', createdByUserId: USER_ID },
        fakeTx,
      );
      expect(auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: USER_ID,
          actorType: 'user',
          action: 'campaigns.created',
          outcome: 'success',
          targetType: 'campaign',
          targetId: CAMPAIGN_ID,
          requestId: 'req-1',
        }),
        fakeTx,
      );
      expect(dto).toEqual({
        id: CAMPAIGN_ID,
        organisationId: ORG_ID,
        number: 1,
        name: 'Winter Campaign',
        stage: 'brief',
        step: 'brief',
        startedAt: NOW.toISOString(),
        createdByUserId: USER_ID,
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      });
    });

    it('lists paginated campaigns and reads or renames a campaign', async () => {
      const { useCases, auditLog, fakeTx } = createHarness({ accessRole: 'platform_staff' });

      const listed = await useCases.listCampaigns({
        actor,
        organisationId: ORG_ID,
        page: 1,
        limit: 20,
      });
      expect(listed.items).toHaveLength(1);
      expect(listed.pagination).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });

      const got = await useCases.getCampaign({
        actor,
        organisationId: ORG_ID,
        campaignId: CAMPAIGN_ID,
      });
      expect(got.id).toBe(CAMPAIGN_ID);

      const renamed = await useCases.renameCampaign({
        actor,
        organisationId: ORG_ID,
        campaignId: CAMPAIGN_ID,
        name: 'Renamed Campaign',
        requestId: 'req-2',
      });
      expect(renamed.name).toBe('Renamed Campaign');
      expect(auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: 'admin',
          action: 'campaigns.renamed',
          targetId: CAMPAIGN_ID,
        }),
        fakeTx,
      );
    });
  });

  describe('edge cases', () => {
    it('returns totalPages 0 when an organisation has no campaigns', async () => {
      const { useCases, campaignRepository } = createHarness();
      vi.mocked(campaignRepository.list).mockResolvedValueOnce({ items: [], total: 0 });

      const listed = await useCases.listCampaigns({
        actor,
        organisationId: ORG_ID,
        page: 1,
        limit: 20,
      });

      expect(listed).toEqual({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });
  });

  describe('error cases', () => {
    it('throws NotFoundError when getting or renaming a missing campaign', async () => {
      const { useCases, campaignRepository, auditLog } = createHarness();
      vi.mocked(campaignRepository.findById).mockResolvedValueOnce(null);
      vi.mocked(campaignRepository.updateName).mockResolvedValueOnce(null);

      await expect(
        useCases.getCampaign({ actor, organisationId: ORG_ID, campaignId: CAMPAIGN_ID }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        useCases.renameCampaign({
          actor,
          organisationId: ORG_ID,
          campaignId: CAMPAIGN_ID,
          name: 'New Name',
          requestId: 'req-3',
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(auditLog.append).not.toHaveBeenCalled();
    });
  });
});
