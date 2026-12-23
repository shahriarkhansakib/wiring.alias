import { PLAN_MAX_AMOUNT_POISHA } from '@alias/contracts';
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
import type { BriefRecord } from '../../briefs/index.js';
import type { CampaignRecord } from '../../campaigns/index.js';
import type { PlanRepositoryPort } from '../domain/ports.js';
import type { BudgetPlanRecord } from '../domain/types.js';
import { createPlansUseCases } from './use-cases.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const CAMP_ID = '01955e6a-0000-7000-8000-000000000020';
const PLAN_ID = '01955e6a-0000-7000-8000-000000000030';
const STAFF_ID = '01955e6a-0000-7000-8000-000000000040';
const CLIENT_ID = '01955e6a-0000-7000-8000-000000000050';
const NOW = new Date('2026-12-22T09:00:00.000Z');

function makeActor(userId: string, name: string): AuthenticatedIdentity {
  return {
    userId,
    sessionId: '01955e6a-0000-7000-8000-000000000099',
    email: `${userId}@example.com`,
    name,
    emailVerified: true,
    mfaEnabled: false,
  };
}

const staffActor = makeActor(STAFF_ID, 'Nusrat Jahan');
const clientActor = makeActor(CLIENT_ID, 'Farzana');

function makePlan(overrides: Partial<BudgetPlanRecord> = {}): BudgetPlanRecord {
  return {
    id: PLAN_ID,
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: 'staff_review',
    totalPoisha: 3_000_000,
    durationDays: 14,
    expectedMessagesLow: 150,
    expectedMessagesHigh: 250,
    allocations: [
      { placement: 'facebook_feed', amount: 1_500_000 },
      { placement: 'instagram_feed', amount: 900_000 },
      { placement: 'stories', amount: 600_000 },
    ],
    researchPoints: ['Peak conversions occur 7–10 pm.'],
    competitorNotes: ['Local bakeries skip pricing.'],
    assumptions: ['DM response within 15 mins.'],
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

function makeHarness(accessRole: 'platform_staff' | 'owner' = 'platform_staff') {
  const tx = {} as TransactionContext;
  const auditAppend = vi.fn(async () => {});
  const unitOfWork: UnitOfWork = {
    runInTransaction: async (fn) => fn(tx),
    runWithAdvisoryLock: async (_key, fn) => fn(tx),
  };
  const authorizationEngine = {
    authorizeOrganisation: vi.fn(
      async (actor, organisationId, permission) =>
        ({
          organisationId,
          actorUserId: actor.userId,
          accessRole,
          permission,
        }) as unknown as OrganisationScope,
    ),
    resolveAccessContext: vi.fn(async (actor) => ({
      principalType: accessRole === 'platform_staff' ? 'admin' : 'user',
      platformRoleKey: accessRole === 'platform_staff' ? 'platform_admin' : null,
      requirePlatformMfa: false,
      mfaRequired: false,
      user: actor,
    })),
    findAccessibleOrganisationIds: vi.fn(async () => [ORG_ID]),
  } as unknown as AuthorizationEnginePort;

  const planRepository: PlanRepositoryPort = {
    createNextVersion: vi.fn(async (_scope, input) =>
      makePlan({
        totalPoisha: input.totalPoisha,
        allocations: [...input.allocations],
        expectedMessagesLow: input.expectedMessagesLow,
        expectedMessagesHigh: input.expectedMessagesHigh,
      }),
    ),
    listByCampaign: vi.fn(async () => [makePlan()]),
    findLatestByCampaign: vi.fn(async () => null),
    findById: vi.fn(async () => makePlan()),
    findByIdForUpdate: vi.fn(async () => makePlan()),
    recordStaffApproval: vi.fn(async (_scope, input) =>
      makePlan({
        status: input.nextStatus,
        staffApprovedByUserId: input.staffApprovedByUserId,
        staffApprovedAt: input.staffApprovedAt,
      }),
    ),
    recordClientDecision: vi.fn(async (_scope, input) =>
      makePlan({
        status: input.clientDecision,
        staffApprovedByUserId: STAFF_ID,
        staffApprovedAt: NOW,
        clientDecision: input.clientDecision,
        clientDecidedByUserId: input.clientDecidedByUserId,
        clientDecidedAt: input.clientDecidedAt,
        clientComment: input.clientComment,
      }),
    ),
    listPlannerQueue: vi.fn(async () => ({ items: [], total: 0 })),
    hasApprovedForCampaign: vi.fn(async () => false),
    findLatestApprovedByCampaign: vi.fn(async () => null),
  };

  const campaign: CampaignRecord = {
    id: CAMP_ID,
    organisationId: ORG_ID,
    number: 1,
    name: 'Eid Launch',
    stage: 'plan',
    startedAt: NOW,
    createdByUserId: CLIENT_ID,
    createdAt: NOW,
    updatedAt: NOW,
  };
  const brief: BriefRecord = {
    id: '01955e6a-0000-7000-8000-000000000060',
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: 'approved',
    businessName: 'Kanchan Bake House',
    offer: 'Custom cakes from ৳1,500',
    goal: 'More orders via DMs',
    audienceAreas: ['Dhanmondi'],
    audienceAgeMin: 22,
    audienceAgeMax: 45,
    audienceInterests: ['Cakes'],
    budget: 3_000_000,
    durationDays: 14,
    keyMessage: 'Fresh baked',
    tone: 'Warm',
    createdByUserId: STAFF_ID,
    staffApprovedByUserId: STAFF_ID,
    staffApprovedAt: NOW,
    clientDecision: 'approved',
    clientDecidedByUserId: CLIENT_ID,
    clientDecidedAt: NOW,
    clientComment: null,
    createdAt: NOW,
    updatedAt: NOW,
  };

  const findCampaignInOrg = vi.fn(async () => campaign);
  const findLatestBriefInOrg = vi.fn(async () => brief);
  const updateCampaignStage = vi.fn(async (_scope, _campaignId, stage) => ({
    ...campaign,
    stage,
  }));

  const useCases = createPlansUseCases({
    unitOfWork,
    authorizationEngine,
    planRepository,
    auditLog: { append: auditAppend } as AuditLogPort,
    findCampaignInOrg,
    findLatestBriefInOrg,
    updateCampaignStage,
  });

  return {
    useCases,
    planRepository,
    auditAppend,
    findCampaignInOrg,
    findLatestBriefInOrg,
    updateCampaignStage,
    brief,
    scope: makeScope(accessRole),
    authorizationEngine,
  };
}

function makeScope(accessRole: 'platform_staff' | 'owner') {
  return {
    organisationId: ORG_ID,
    actorUserId: accessRole === 'platform_staff' ? STAFF_ID : CLIENT_ID,
    accessRole,
    permission: 'organisation:plans:write',
  } as unknown as OrganisationScope;
}

describe('plans use cases', () => {
  describe('happy paths', () => {
    it('generates v1 plan with audit log, lists/reads plans, and paginates planner queue', async () => {
      const h = makeHarness('platform_staff');
      const generated = await h.useCases.generatePlan({
        actor: staffActor,
        organisationId: ORG_ID,
        body: { campaignId: CAMP_ID },
        requestId: 'req-1',
      });
      expect(generated.plan.totalPoisha).toBe(3_000_000);
      expect(h.auditAppend).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'plans.generated',
          outcome: 'success',
          requestId: 'req-1',
        }),
        expect.anything(),
      );

      expect(
        (
          await h.useCases.listPlans({
            actor: staffActor,
            organisationId: ORG_ID,
            campaignId: CAMP_ID,
          })
        ).total,
      ).toBe(1);
      expect(
        (
          await h.useCases.getLatestPlan({
            actor: staffActor,
            organisationId: ORG_ID,
            campaignId: CAMP_ID,
          })
        ).plan,
      ).toBeNull();
      expect(
        (await h.useCases.getPlan({ actor: staffActor, organisationId: ORG_ID, planId: PLAN_ID }))
          .plan.id,
      ).toBe(PLAN_ID);
      expect(
        (await h.useCases.listPlannerQueue({ actor: staffActor, page: 1, limit: 20 })).pagination,
      ).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    });

    it('supports staff approval, client approval advancing stage to creatives, request-changes v2 revision, and hasApprovedBudgetPlan', async () => {
      const staffHarness = makeHarness('platform_staff');
      const internal = await staffHarness.useCases.approvePlan({
        actor: staffActor,
        organisationId: ORG_ID,
        planId: PLAN_ID,
        internalOnly: true,
        requestId: 'req-staff-int',
      });
      expect(internal.plan.status).toBe('staff_review');

      const sent = await staffHarness.useCases.approvePlan({
        actor: staffActor,
        organisationId: ORG_ID,
        planId: PLAN_ID,
        requestId: 'req-staff-send',
      });
      expect(sent.plan.status).toBe('client_review');

      const clientHarness = makeHarness('owner');
      vi.mocked(clientHarness.planRepository.findByIdForUpdate).mockResolvedValue(
        makePlan({
          status: 'client_review',
          staffApprovedByUserId: STAFF_ID,
          staffApprovedAt: NOW,
        }),
      );
      const approved = await clientHarness.useCases.approvePlan({
        actor: clientActor,
        organisationId: ORG_ID,
        planId: PLAN_ID,
        requestId: 'req-client-app',
      });
      expect(approved.plan.status).toBe('approved');
      expect(clientHarness.updateCampaignStage).toHaveBeenCalledWith(
        expect.anything(),
        CAMP_ID,
        'creatives',
        expect.anything(),
      );

      await clientHarness.useCases.requestPlanChanges({
        actor: clientActor,
        organisationId: ORG_ID,
        planId: PLAN_ID,
        comment: 'Focus on Eid dinner boxes',
        requestId: 'req-chg',
      });
      expect(clientHarness.planRepository.createNextVersion).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          campaignId: CAMP_ID,
          status: 'staff_review',
          researchPoints: expect.arrayContaining([
            expect.stringContaining('Revised per feedback: Focus on Eid dinner boxes'),
          ]),
        }),
        expect.anything(),
      );

      expect(await clientHarness.useCases.hasApprovedBudgetPlan(clientHarness.scope, CAMP_ID)).toBe(
        false,
      );
      vi.mocked(clientHarness.planRepository.hasApprovedForCampaign).mockResolvedValueOnce(true);
      expect(await clientHarness.useCases.hasApprovedBudgetPlan(clientHarness.scope, CAMP_ID)).toBe(
        true,
      );
    });
  });

  describe('edge cases', () => {
    it('passes client_visible Q1 filter for non-staff reads and rejects over-limit brief budget with ValidationError', async () => {
      const clientHarness = makeHarness('owner');
      await clientHarness.useCases.listPlans({
        actor: clientActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
      });
      expect(clientHarness.planRepository.listByCampaign).toHaveBeenCalledWith(
        expect.anything(),
        CAMP_ID,
        { visibility: 'client_visible' },
      );

      const staffHarness = makeHarness('platform_staff');
      staffHarness.findLatestBriefInOrg.mockResolvedValueOnce({
        ...staffHarness.brief,
        budget: PLAN_MAX_AMOUNT_POISHA + 1,
      });
      await expect(
        staffHarness.useCases.generatePlan({
          actor: staffActor,
          organisationId: ORG_ID,
          body: { campaignId: CAMP_ID },
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('error cases', () => {
    it('rejects client generate/queue with 403, missing campaign/plan with 404, unapproved brief or duplicate with 409', async () => {
      const clientHarness = makeHarness('owner');
      await expect(
        clientHarness.useCases.generatePlan({
          actor: clientActor,
          organisationId: ORG_ID,
          body: { campaignId: CAMP_ID },
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        clientHarness.useCases.listPlannerQueue({ actor: clientActor, page: 1, limit: 20 }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      const staffHarness = makeHarness('platform_staff');
      staffHarness.findLatestBriefInOrg.mockResolvedValueOnce({
        ...staffHarness.brief,
        status: 'client_review',
      });
      await expect(
        staffHarness.useCases.generatePlan({
          actor: staffActor,
          organisationId: ORG_ID,
          body: { campaignId: CAMP_ID },
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      vi.mocked(staffHarness.planRepository.findLatestByCampaign).mockResolvedValueOnce(makePlan());
      await expect(
        staffHarness.useCases.generatePlan({
          actor: staffActor,
          organisationId: ORG_ID,
          body: { campaignId: CAMP_ID },
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      vi.mocked(staffHarness.planRepository.findById).mockResolvedValueOnce(null);
      await expect(
        staffHarness.useCases.getPlan({
          actor: staffActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('enforces approval & request-changes role/Q1/status error order (400, 403, 404, 409)', async () => {
      const staffHarness = makeHarness('platform_staff');
      vi.mocked(staffHarness.planRepository.findByIdForUpdate).mockResolvedValueOnce(
        makePlan({ status: 'client_review' }),
      );
      await expect(
        staffHarness.useCases.approvePlan({
          actor: staffActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        staffHarness.useCases.requestPlanChanges({
          actor: staffActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
          comment: 'Staff cannot request changes',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      const clientHarness = makeHarness('owner');
      await expect(
        clientHarness.useCases.requestPlanChanges({
          actor: clientActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
          comment: '   ',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      vi.mocked(clientHarness.planRepository.findByIdForUpdate).mockResolvedValueOnce(
        makePlan({ status: 'staff_review' }),
      );
      await expect(
        clientHarness.useCases.approvePlan({
          actor: clientActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      vi.mocked(clientHarness.planRepository.findByIdForUpdate).mockResolvedValueOnce(
        makePlan({ status: 'client_review' }),
      );
      await expect(
        clientHarness.useCases.approvePlan({
          actor: clientActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
          internalOnly: true,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      vi.mocked(clientHarness.planRepository.findByIdForUpdate).mockResolvedValueOnce(
        makePlan({ status: 'approved' }),
      );
      await expect(
        clientHarness.useCases.approvePlan({
          actor: clientActor,
          organisationId: ORG_ID,
          planId: PLAN_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
