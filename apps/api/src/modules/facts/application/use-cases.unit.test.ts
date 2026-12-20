import { describe, expect, it, vi } from 'vitest';
import type { AuditLogPort } from '../../../shared/audit.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from '../domain/ports.js';
import type { ClientFactsRecord, KnowledgeFactRecord } from '../domain/types.js';
import { createFactsUseCases } from './use-cases.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const FACT_ID = '01955e6a-0000-7000-8000-000000000020';
const CLIENT_FACTS_ROW_ID = '01955e6a-0000-7000-8000-000000000021';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000030';
const CLIENT_USER_ID = '01955e6a-0000-7000-8000-000000000040';
const STAFF_USER_ID = '01955e6a-0000-7000-8000-000000000050';
const NOW = new Date('2026-12-20T10:00:00.000Z');

const clientActor: AuthenticatedIdentity = {
  userId: CLIENT_USER_ID,
  sessionId: '01955e6a-0000-7000-8000-000000000091',
  email: 'client@example.com',
  name: 'Client Owner',
  emailVerified: true,
  mfaEnabled: false,
};

const staffActor: AuthenticatedIdentity = {
  userId: STAFF_USER_ID,
  sessionId: '01955e6a-0000-7000-8000-000000000092',
  email: 'staff@example.com',
  name: 'Nusrat Jahan',
  emailVerified: true,
  mfaEnabled: true,
};

function makeScope(
  actorUserId: string,
  accessRole: 'owner' | 'member' | 'platform_staff',
): OrganisationScope {
  return {
    organisationId: ORG_ID,
    actorUserId,
    accessRole,
    permission: 'organisation:facts:write',
  } as unknown as OrganisationScope;
}

function makeClientFactsRecord(data: Record<string, unknown> = {}): ClientFactsRecord {
  return {
    id: CLIENT_FACTS_ROW_ID,
    organisationId: ORG_ID,
    data,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeKnowledgeFactRecord(
  overrides: Partial<KnowledgeFactRecord> = {},
): KnowledgeFactRecord {
  return {
    id: FACT_ID,
    organisationId: ORG_ID,
    campaignId: null,
    statement: 'Delivers across Dhaka in 24 hours',
    source: 'chat',
    createdByUserId: CLIENT_USER_ID,
    learnedAt: NOW,
    ...overrides,
  };
}

function createHarness(
  options: {
    accessRole?: 'owner' | 'member' | 'platform_staff';
    clientFactsRecord?: ClientFactsRecord | null;
    knowledgeFactRecord?: KnowledgeFactRecord | null;
    campaignExists?: boolean;
  } = {},
) {
  const fakeTx = {} as TransactionContext;
  const unitOfWork: UnitOfWork = {
    async runInTransaction(fn) {
      return fn(fakeTx);
    },
    async runWithAdvisoryLock(_key, fn) {
      return fn(fakeTx);
    },
  };

  const role = options.accessRole ?? 'platform_staff';
  const authorizationEngine = {
    authorizeOrganisation: vi.fn(async (actor: AuthenticatedIdentity) =>
      makeScope(actor.userId, role),
    ),
  } as unknown as AuthorizationEnginePort;

  const clientFactsRecord =
    options.clientFactsRecord === undefined ? null : options.clientFactsRecord;
  const clientFactsRepository: ClientFactsRepositoryPort = {
    findByOrganisation: vi.fn().mockResolvedValue(clientFactsRecord),
    mergeData: vi
      .fn()
      .mockResolvedValue(
        makeClientFactsRecord({ ...(clientFactsRecord?.data ?? {}), companyName: 'Kanchan' }),
      ),
    upsertData: vi.fn().mockResolvedValue(makeClientFactsRecord()),
  };

  const factRecord =
    options.knowledgeFactRecord === undefined
      ? makeKnowledgeFactRecord()
      : options.knowledgeFactRecord;
  const knowledgeFactsRepository: KnowledgeFactsRepositoryPort = {
    create: vi.fn().mockResolvedValue(factRecord ?? makeKnowledgeFactRecord()),
    createMany: vi.fn().mockResolvedValue(factRecord ? [factRecord] : []),
    listByOrganisation: vi
      .fn()
      .mockResolvedValue({ items: factRecord ? [factRecord] : [], total: factRecord ? 1 : 0 }),
    findById: vi.fn().mockResolvedValue(factRecord),
    updateStatement: vi
      .fn()
      .mockResolvedValue(factRecord ? { ...factRecord, statement: 'Updated fact' } : null),
    deleteById: vi.fn().mockResolvedValue(Boolean(factRecord)),
  };

  const auditLog: AuditLogPort = {
    append: vi.fn().mockResolvedValue(undefined),
  };

  const useCases = createFactsUseCases({
    unitOfWork,
    authorizationEngine,
    clientFactsRepository,
    knowledgeFactsRepository,
    auditLog,
    campaignExistsInOrg: vi.fn().mockResolvedValue(options.campaignExists ?? true),
  });

  return {
    useCases,
    authorizationEngine,
    clientFactsRepository,
    knowledgeFactsRepository,
    auditLog,
    fakeTx,
  };
}

describe('facts use cases', () => {
  describe('client facts', () => {
    it('returns empty 45-field defaults when no record exists and normalized facts when one does', async () => {
      const emptyHarness = createHarness({ accessRole: 'platform_staff', clientFactsRecord: null });
      const empty = await emptyHarness.useCases.getClientFacts({
        actor: staffActor,
        organisationId: ORG_ID,
      });
      expect(empty.clientFacts.organisationId).toBe(ORG_ID);
      expect(empty.clientFacts.companyName).toBeNull();
      expect(empty.clientFacts.brandColors).toEqual([]);
      expect(empty.createdAt).toBeNull();
      expect(empty.updatedAt).toBeNull();

      const populatedHarness = createHarness({
        accessRole: 'platform_staff',
        clientFactsRecord: makeClientFactsRecord({
          companyName: 'Kanchan Bake House',
          totalBudget: 1_500_000,
          brandColors: ['Cream', 'Gold'],
        }),
      });
      const existing = await populatedHarness.useCases.getClientFacts({
        actor: staffActor,
        organisationId: ORG_ID,
      });
      expect(existing.clientFacts.companyName).toBe('Kanchan Bake House');
      expect(existing.clientFacts.totalBudget).toBe(1_500_000);
      expect(existing.clientFacts.brandColors).toEqual(['Cream', 'Gold']);
      expect(existing.createdAt).toBe(NOW.toISOString());
    });

    it('merges single or multiple fields atomically via mergeData and logs an audit row in the transaction', async () => {
      const h = createHarness({
        accessRole: 'platform_staff',
        clientFactsRecord: makeClientFactsRecord({
          industry: 'Bakery',
          brandColors: ['Warm Brown'],
        }),
      });
      vi.mocked(h.clientFactsRepository.mergeData).mockResolvedValue(
        makeClientFactsRecord({
          industry: 'Bakery',
          brandColors: ['Warm Brown'],
          website: 'https://kanchan.example',
          totalBudget: 2_000_000,
        }),
      );

      const updated = await h.useCases.updateClientFact({
        actor: staffActor,
        organisationId: ORG_ID,
        patch: {
          website: '  https://kanchan.example  ',
          totalBudget: 2_000_000,
        },
        requestId: 'req-cf-1',
      });

      expect(h.clientFactsRepository.mergeData).toHaveBeenCalledWith(
        expect.anything(),
        { website: 'https://kanchan.example', totalBudget: 2_000_000 },
        h.fakeTx,
      );
      expect(updated.clientFacts.industry).toBe('Bakery');
      expect(updated.clientFacts.website).toBe('https://kanchan.example');
      expect(updated.clientFacts.totalBudget).toBe(2_000_000);
      expect(h.auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'facts.client_facts.updated',
          outcome: 'success',
          targetId: CLIENT_FACTS_ROW_ID,
          requestId: 'req-cf-1',
        }),
        h.fakeTx,
      );
    });

    it('rejects invalid field values, unknown fields, and non-staff access', async () => {
      const staffHarness = createHarness({ accessRole: 'platform_staff' });
      for (const badPatch of [
        {},
        { bogus: 'nope' },
        { companyName: '   ' },
        { brandColors: ['  '] },
        { totalBudget: -50 },
        { totalBudget: 12.5 },
        { expectedLaunchDate: 'not-iso' },
      ]) {
        await expect(
          staffHarness.useCases.updateClientFact({
            actor: staffActor,
            organisationId: ORG_ID,
            patch: badPatch,
            requestId: null,
          }),
        ).rejects.toBeInstanceOf(ValidationError);
      }

      const clientHarness = createHarness({ accessRole: 'owner' });
      await expect(
        clientHarness.useCases.getClientFacts({ actor: clientActor, organisationId: ORG_ID }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        clientHarness.useCases.updateClientFact({
          actor: clientActor,
          organisationId: ORG_ID,
          patch: { companyName: 'Allowed' },
          requestId: 'req-forbid',
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(clientHarness.auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'facts.client_facts.update.rejected',
          outcome: 'rejected',
        }),
      );
    });

    it('propagates repository and audit failures cleanly', async () => {
      const h = createHarness({ accessRole: 'platform_staff' });
      vi.mocked(h.auditLog.append).mockRejectedValueOnce(new Error('audit write failed'));

      await expect(
        h.useCases.updateClientFact({
          actor: staffActor,
          organisationId: ORG_ID,
          patch: { companyName: 'Kanchan' },
          requestId: null,
        }),
      ).rejects.toThrow('audit write failed');
    });
  });

  describe('knowledge facts', () => {
    it('lists, retrieves, adds chat-sourced facts, updates statements, and deletes facts with audits', async () => {
      const h = createHarness({ accessRole: 'owner' });

      const listRes = await h.useCases.listKnowledgeFacts({
        actor: clientActor,
        organisationId: ORG_ID,
        page: 1,
        limit: 20,
      });
      expect(listRes.items).toHaveLength(1);
      expect(listRes.pagination).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });

      const getRes = await h.useCases.getKnowledgeFact({
        actor: clientActor,
        organisationId: ORG_ID,
        factId: FACT_ID,
      });
      expect(getRes.fact.id).toBe(FACT_ID);

      const addRes = await h.useCases.addClientKnowledgeFact({
        actor: clientActor,
        organisationId: ORG_ID,
        statement: '  Delivers across Dhaka in 24 hours  ',
        campaignId: CAMPAIGN_ID,
        source: 'chat',
        requestId: 'req-kf-1',
      });
      expect(h.knowledgeFactsRepository.create).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          campaignId: CAMPAIGN_ID,
          statement: 'Delivers across Dhaka in 24 hours',
          source: 'chat',
          createdByUserId: CLIENT_USER_ID,
        }),
        h.fakeTx,
      );
      expect(addRes.fact.source).toBe('chat');

      const updRes = await h.useCases.updateKnowledgeFact({
        actor: clientActor,
        organisationId: ORG_ID,
        factId: FACT_ID,
        statement: '  Updated fact  ',
        requestId: 'req-kf-2',
      });
      expect(updRes.fact.statement).toBe('Updated fact');

      const delRes = await h.useCases.deleteKnowledgeFact({
        actor: clientActor,
        organisationId: ORG_ID,
        factId: FACT_ID,
        requestId: 'req-kf-3',
      });
      expect(delRes).toEqual({ deleted: true, id: FACT_ID });
      expect(h.auditLog.append).toHaveBeenCalledTimes(3);
    });

    it('rejects empty statements, invalid sources, and reserved brief/campaign sources', async () => {
      const h = createHarness({ accessRole: 'owner' });

      await expect(
        h.useCases.addClientKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          statement: '   ',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        h.useCases.addClientKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          statement: 'Valid',
          source: 'invalid' as unknown as 'chat',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      for (const reserved of ['brief', 'campaign'] as const) {
        await expect(
          h.useCases.addClientKnowledgeFact({
            actor: clientActor,
            organisationId: ORG_ID,
            statement: 'Valid',
            source: reserved,
            requestId: null,
          }),
        ).rejects.toBeInstanceOf(ForbiddenError);
      }

      await expect(
        h.useCases.updateKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          factId: FACT_ID,
          statement: '  ',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('returns NotFoundError when knowledge fact or target campaign is outside organisation scope', async () => {
      const missingFactHarness = createHarness({
        accessRole: 'owner',
        knowledgeFactRecord: null,
      });

      await expect(
        missingFactHarness.useCases.getKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          factId: FACT_ID,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        missingFactHarness.useCases.updateKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          factId: FACT_ID,
          statement: 'Nope',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        missingFactHarness.useCases.deleteKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          factId: FACT_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      const missingCampaignHarness = createHarness({
        accessRole: 'owner',
        campaignExists: false,
      });
      await expect(
        missingCampaignHarness.useCases.addClientKnowledgeFact({
          actor: clientActor,
          organisationId: ORG_ID,
          statement: 'Cross-tenant campaign attempt',
          campaignId: CAMPAIGN_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
