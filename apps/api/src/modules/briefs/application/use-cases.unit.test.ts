import { buildEmptyClientFacts } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { AuditLogPort } from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import type { CampaignRecord, CampaignRepositoryPort } from '../../campaigns/index.js';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from '../../facts/index.js';
import type { BriefRepositoryPort } from '../domain/ports.js';
import type { BriefRecord } from '../domain/types.js';
import { createBriefsUseCases } from './use-cases.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000020';
const BRIEF_ID = '01955e6a-0000-7000-8000-000000000030';
const STAFF_ID = '01955e6a-0000-7000-8000-000000000040';
const CLIENT_ID = '01955e6a-0000-7000-8000-000000000050';
const NOW = new Date('2026-12-20T10:00:00.000Z');

function makeActor(userId: string, name: string): AuthenticatedIdentity {
  return {
    userId,
    sessionId: '01955e6a-0000-7000-8000-000000000099',
    email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
    name,
    emailVerified: true,
    mfaEnabled: false,
  };
}

const staffActor = makeActor(STAFF_ID, 'Nusrat Jahan');
const clientActor = makeActor(CLIENT_ID, 'Tariq Rahman');

function makeScope(
  accessRole: 'owner' | 'member' | 'platform_staff',
  actorUserId: string,
): OrganisationScope {
  return {
    organisationId: ORG_ID,
    actorUserId,
    accessRole,
    permission: 'organisation:briefs:write',
  } as unknown as OrganisationScope;
}

function makeCampaign(overrides: Partial<CampaignRecord> = {}): CampaignRecord {
  return {
    id: CAMPAIGN_ID,
    organisationId: ORG_ID,
    number: 1,
    name: 'Winter Campaign',
    stage: 'brief',
    startedAt: NOW,
    createdByUserId: CLIENT_ID,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeBrief(overrides: Partial<BriefRecord> = {}): BriefRecord {
  return {
    id: BRIEF_ID,
    organisationId: ORG_ID,
    campaignId: CAMPAIGN_ID,
    version: 1,
    status: 'staff_review',
    businessName: 'Kanchan Bake House',
    offer: 'Custom cakes for birthdays and celebrations, from ৳1,500',
    goal: 'More orders through Facebook and Instagram messages',
    audienceAreas: ['Dhanmondi', 'Mohammadpur', 'Lalmatia'],
    audienceAgeMin: 22,
    audienceAgeMax: 45,
    audienceInterests: ['Birthday parties', 'Desserts and baking', 'Food delivery'],
    budget: 3_000_000,
    durationDays: 14,
    keyMessage: 'Custom cakes, baked at home and delivered to your door',
    tone: 'Warm and friendly',
    createdByUserId: STAFF_ID,
    staffApprovedByUserId: null,
    staffApprovedAt: null,
    clientDecision: null,
    clientDecidedByUserId: null,
    clientDecidedAt: null,
    clientComment: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function createHarness(accessRole: 'owner' | 'member' | 'platform_staff' = 'platform_staff') {
  const fakeTx = {} as TransactionContext;
  const unitOfWork: UnitOfWork = {
    async runInTransaction(fn) {
      return fn(fakeTx);
    },
    async runWithAdvisoryLock(_key, fn) {
      return fn(fakeTx);
    },
  };

  const scope = makeScope(accessRole, accessRole === 'platform_staff' ? STAFF_ID : CLIENT_ID);
  const authorizationEngine = {
    authorizeOrganisation: vi.fn().mockResolvedValue(scope),
  } as unknown as AuthorizationEnginePort;

  const briefRepository: BriefRepositoryPort = {
    listBriefQueue: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    createNextVersion: vi.fn().mockResolvedValue(makeBrief()),
    listByCampaign: vi.fn().mockResolvedValue([makeBrief()]),
    findLatestByCampaign: vi.fn().mockResolvedValue(null),
    findById: vi.fn().mockResolvedValue(makeBrief()),
    findByIdForUpdate: vi.fn().mockResolvedValue(makeBrief()),
    recordStaffApproval: vi.fn().mockResolvedValue(
      makeBrief({
        status: 'client_review',
        staffApprovedByUserId: STAFF_ID,
        staffApprovedAt: NOW,
      }),
    ),
    recordClientDecision: vi.fn().mockResolvedValue(
      makeBrief({
        status: 'approved',
        staffApprovedByUserId: STAFF_ID,
        staffApprovedAt: NOW,
        clientDecision: 'approved',
        clientDecidedByUserId: CLIENT_ID,
        clientDecidedAt: NOW,
      }),
    ),
  };

  const campaignRepository: CampaignRepositoryPort = {
    createNext: vi.fn(),
    list: vi.fn(),
    findById: vi.fn().mockResolvedValue(makeCampaign()),
    updateName: vi.fn(),
    updateStage: vi.fn().mockResolvedValue(makeCampaign({ stage: 'plan' })),
  };

  const clientFactsRepository: ClientFactsRepositoryPort = {
    findByOrganisation: vi.fn().mockResolvedValue(null),
    upsertData: vi.fn(),
    mergeData: vi.fn(),
  };

  const knowledgeFactsRepository: KnowledgeFactsRepositoryPort = {
    listByOrganisation: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    findById: vi.fn(),
    create: vi.fn().mockResolvedValue({
      id: '01955e6a-0000-7000-8000-000000000060',
      organisationId: ORG_ID,
      campaignId: CAMPAIGN_ID,
      statement: 'Approved brief fact',
      source: 'brief',
      createdByUserId: CLIENT_ID,
      learnedAt: NOW,
    }),
    createMany: vi.fn(),
    updateStatement: vi.fn(),
    deleteById: vi.fn(),
  };

  const auditLog: AuditLogPort = {
    append: vi.fn().mockResolvedValue(undefined),
  };

  const useCases = createBriefsUseCases({
    unitOfWork,
    authorizationEngine,
    briefRepository,
    campaignRepository,
    clientFactsRepository,
    knowledgeFactsRepository,
    auditLog,
    findOrganisationByScope: vi.fn().mockResolvedValue({ name: 'Kanchan Bake House' }),
  });

  return {
    useCases,
    authorizationEngine,
    briefRepository,
    campaignRepository,
    clientFactsRepository,
    knowledgeFactsRepository,
    auditLog,
    fakeTx,
    scope,
  };
}

describe('briefs use cases', () => {
  it('generates v1 deterministically from ClientFacts & KnowledgeFacts for platform staff', async () => {
    const {
      useCases,
      briefRepository,
      clientFactsRepository,
      knowledgeFactsRepository,
      auditLog,
      fakeTx,
    } = createHarness('platform_staff');

    vi.mocked(clientFactsRepository.findByOrganisation).mockResolvedValue({
      id: 'cf-1',
      organisationId: ORG_ID,
      data: {
        ...buildEmptyClientFacts(ORG_ID),
        companyName: 'Sreemangal Leaf',
        primaryOffer: 'Organic single-estate tea gift tins',
        primaryObjective: 'Increase online tea box orders',
        location: 'Sylhet, Chattogram',
        totalBudget: 2_500_000,
        targetDuration: '2 weeks',
      },
      createdAt: NOW,
      updatedAt: NOW,
    });
    vi.mocked(knowledgeFactsRepository.listByOrganisation).mockResolvedValue({
      items: [
        {
          id: 'kf-1',
          organisationId: ORG_ID,
          campaignId: null,
          statement: 'Harvested in Sylhet hills',
          source: 'chat',
          createdByUserId: CLIENT_ID,
          learnedAt: NOW,
        },
      ],
      total: 1,
    });

    const result = await useCases.generateBrief({
      actor: staffActor,
      organisationId: ORG_ID,
      campaignId: CAMPAIGN_ID,
      requestId: 'req-gen-1',
    });

    expect(briefRepository.createNextVersion).toHaveBeenCalledWith(
      expect.objectContaining({ organisationId: ORG_ID }),
      expect.objectContaining({
        campaignId: CAMPAIGN_ID,
        status: 'staff_review',
        businessName: 'Sreemangal Leaf',
        offer: 'Organic single-estate tea gift tins',
        budget: 2_500_000,
        // The saved knowledge fact is not used: it may be a private note or a chat answer.
        keyMessage: 'Organic single-estate tea gift tins',
      }),
      fakeTx,
    );
    expect(auditLog.append).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'briefs.generated',
        outcome: 'success',
        actorType: 'admin',
      }),
      fakeTx,
    );
    expect(result.brief.version).toBe(1);
  });

  it('rejects generateBrief with 409 and machine-readable missing facts when client facts are absent', async () => {
    const { useCases, auditLog } = createHarness('platform_staff');

    try {
      await useCases.generateBrief({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMPAIGN_ID,
        requestId: 'req-gen-missing',
      });
      expect.unreachable('Expected ConflictError');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictError);
      expect((error as ConflictError).details?.map((d) => d.path)).toEqual([
        'offer',
        'goal',
        'areas',
        'budget',
        'duration',
      ]);
    }

    expect(auditLog.append).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'briefs.generate.rejected',
        outcome: 'rejected',
      }),
    );
  });

  it('denies client users calling generateBrief and records a rejection audit', async () => {
    const { useCases, auditLog } = createHarness('owner');

    await expect(
      useCases.generateBrief({
        actor: clientActor,
        organisationId: ORG_ID,
        campaignId: CAMPAIGN_ID,
        requestId: 'req-gen-denied',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(auditLog.append).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'briefs.generate.rejected', outcome: 'rejected' }),
    );
  });

  it('rejects duplicate brief generation on a campaign with ConflictError', async () => {
    const { useCases, briefRepository, auditLog } = createHarness('platform_staff');
    vi.mocked(briefRepository.findLatestByCampaign).mockResolvedValue(makeBrief());

    await expect(
      useCases.generateBrief({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMPAIGN_ID,
        requestId: 'req-dup',
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(auditLog.append).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'briefs.generate.rejected', outcome: 'rejected' }),
    );
  });

  it('enforces Q1 visibility for client reads while giving staff full visibility', async () => {
    const clientHarness = createHarness('owner');
    vi.mocked(clientHarness.briefRepository.findById).mockResolvedValue(null);
    vi.mocked(clientHarness.briefRepository.findLatestByCampaign).mockResolvedValue(null);
    vi.mocked(clientHarness.briefRepository.listByCampaign).mockResolvedValue([]);

    await expect(
      clientHarness.useCases.getBrief({
        actor: clientActor,
        organisationId: ORG_ID,
        briefId: BRIEF_ID,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(clientHarness.briefRepository.findById).toHaveBeenCalledWith(
      clientHarness.scope,
      BRIEF_ID,
      { visibility: 'client_visible' },
    );

    const latest = await clientHarness.useCases.getLatestBrief({
      actor: clientActor,
      organisationId: ORG_ID,
      campaignId: CAMPAIGN_ID,
    });
    expect(latest.brief).toBeNull();
    expect(clientHarness.briefRepository.findLatestByCampaign).toHaveBeenCalledWith(
      clientHarness.scope,
      CAMPAIGN_ID,
      { visibility: 'client_visible' },
    );

    const staffHarness = createHarness('platform_staff');
    const staffList = await staffHarness.useCases.listBriefs({
      actor: staffActor,
      organisationId: ORG_ID,
      campaignId: CAMPAIGN_ID,
    });
    expect(staffList.total).toBe(1);
    expect(staffHarness.briefRepository.listByCampaign).toHaveBeenCalledWith(
      staffHarness.scope,
      CAMPAIGN_ID,
      { visibility: 'all' },
    );
  });

  it('supports internal staff approval and sending brief to client_review', async () => {
    const { useCases, briefRepository, fakeTx } = createHarness('platform_staff');

    await useCases.approveBrief({
      actor: staffActor,
      organisationId: ORG_ID,
      briefId: BRIEF_ID,
      internalOnly: true,
      requestId: 'req-staff-internal',
    });
    expect(briefRepository.recordStaffApproval).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        nextStatus: 'staff_review',
        expectedCurrentStatus: 'staff_review',
      }),
      fakeTx,
    );

    await useCases.approveBrief({
      actor: staffActor,
      organisationId: ORG_ID,
      briefId: BRIEF_ID,
      requestId: 'req-staff-send',
    });
    expect(briefRepository.recordStaffApproval).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        nextStatus: 'client_review',
        expectedCurrentStatus: 'staff_review',
      }),
      fakeTx,
    );
  });

  it('advances campaign to plan stage and records a brief KnowledgeFact on client approval', async () => {
    const {
      useCases,
      briefRepository,
      campaignRepository,
      knowledgeFactsRepository,
      auditLog,
      fakeTx,
    } = createHarness('owner');
    vi.mocked(briefRepository.findByIdForUpdate).mockResolvedValue(
      makeBrief({
        status: 'client_review',
        staffApprovedByUserId: STAFF_ID,
        staffApprovedAt: NOW,
      }),
    );

    const res = await useCases.approveBrief({
      actor: clientActor,
      organisationId: ORG_ID,
      briefId: BRIEF_ID,
      requestId: 'req-client-approve',
    });

    expect(res.brief.status).toBe('approved');
    expect(campaignRepository.updateStage).toHaveBeenCalledWith(
      expect.anything(),
      CAMPAIGN_ID,
      'plan',
      fakeTx,
    );
    expect(knowledgeFactsRepository.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ campaignId: CAMPAIGN_ID, source: 'brief' }),
      fakeTx,
    );
    expect(auditLog.append).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'briefs.client_approved', outcome: 'success' }),
      fakeTx,
    );
  });

  it('marks v1 changes_requested and creates immutable v2 in staff_review on requestBriefChanges', async () => {
    const { useCases, briefRepository, fakeTx } = createHarness('member');
    vi.mocked(briefRepository.findByIdForUpdate).mockResolvedValue(
      makeBrief({
        status: 'client_review',
        staffApprovedByUserId: STAFF_ID,
        staffApprovedAt: NOW,
      }),
    );
    vi.mocked(briefRepository.recordClientDecision).mockResolvedValue(
      makeBrief({
        status: 'changes_requested',
        clientDecision: 'changes_requested',
        clientComment: 'Add Eid cookie gift boxes',
      }),
    );
    vi.mocked(briefRepository.createNextVersion).mockResolvedValue(
      makeBrief({
        id: '01955e6a-0000-7000-8000-000000000031',
        version: 2,
        status: 'staff_review',
      }),
    );

    const res = await useCases.requestBriefChanges({
      actor: clientActor,
      organisationId: ORG_ID,
      briefId: BRIEF_ID,
      comment: '  Add Eid cookie gift boxes  ',
      requestId: 'req-changes',
    });

    expect(res.brief.status).toBe('changes_requested');
    expect(res.nextVersion.version).toBe(2);
    expect(res.nextVersion.status).toBe('staff_review');
    expect(briefRepository.createNextVersion).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        campaignId: CAMPAIGN_ID,
        status: 'staff_review',
        keyMessage: expect.not.stringContaining('Add Eid cookie gift boxes'),
      }),
      fakeTx,
    );
  });

  it('rejects invalid client/staff transitions, blank comments, and hidden staff_review mutations', async () => {
    const clientHarness = createHarness('owner');
    // Client cannot request changes with blank comment
    await expect(
      clientHarness.useCases.requestBriefChanges({
        actor: clientActor,
        organisationId: ORG_ID,
        briefId: BRIEF_ID,
        comment: '   ',
        requestId: null,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Q1: Client gets 404 when trying to approve or request changes on staff_review brief
    vi.mocked(clientHarness.briefRepository.findByIdForUpdate).mockResolvedValue(
      makeBrief({ status: 'staff_review' }),
    );
    await expect(
      clientHarness.useCases.approveBrief({
        actor: clientActor,
        organisationId: ORG_ID,
        briefId: BRIEF_ID,
        requestId: null,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    // Client cannot approve internalOnly
    vi.mocked(clientHarness.briefRepository.findByIdForUpdate).mockResolvedValue(
      makeBrief({ status: 'client_review' }),
    );
    await expect(
      clientHarness.useCases.approveBrief({
        actor: clientActor,
        organisationId: ORG_ID,
        briefId: BRIEF_ID,
        internalOnly: true,
        requestId: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Staff cannot call requestBriefChanges
    const staffHarness = createHarness('platform_staff');
    await expect(
      staffHarness.useCases.requestBriefChanges({
        actor: staffActor,
        organisationId: ORG_ID,
        briefId: BRIEF_ID,
        comment: 'Not allowed',
        requestId: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
