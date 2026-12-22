import type {
  BudgetPlanDto,
  GeneratePlanRequest,
  LatestPlanResponse,
  ListPlansResponse,
  PlannerQueueResponse,
  PlanResponse,
} from '@alias/contracts';
import {
  type AuditLogPort,
  AuditRejectedError,
  runWithRejectionAudit,
} from '../../../shared/audit.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type {
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationScope,
} from '../../authz/index.js';
import type { BriefRecord } from '../../briefs/index.js';
import type { CampaignRecord } from '../../campaigns/index.js';
import { generateDeterministicPlan } from '../domain/plan-generator.js';
import type { PlanRepositoryPort } from '../domain/ports.js';
import type { BudgetPlanRecord, PlanVisibility } from '../domain/types.js';

function actorTypeForScope(accessRole: OrganisationAccessRole): 'admin' | 'user' {
  return accessRole === 'platform_staff' ? 'admin' : 'user';
}

function visibilityForScope(accessRole: OrganisationAccessRole): PlanVisibility {
  return accessRole === 'platform_staff' ? 'all' : 'client_visible';
}

function campaignPlanLockKey(campaignId: string): bigint {
  const hex = campaignId.replace(/-/g, '').slice(0, 15);
  return hex.length > 0 ? BigInt(`0x${hex}`) : 1n;
}

function toBudgetPlanDto(record: BudgetPlanRecord): BudgetPlanDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    campaignId: record.campaignId,
    version: record.version,
    status: record.status,
    totalPoisha: record.totalPoisha,
    durationDays: record.durationDays,
    allocations: record.allocations.map((line) => ({ ...line })),
    expectedResults: {
      messages: {
        low: record.expectedMessagesLow,
        high: record.expectedMessagesHigh,
      },
    },
    researchSummary: {
      points: [...record.researchPoints],
      competitorNotes: [...record.competitorNotes],
      assumptions: [...record.assumptions],
    },
    createdByUserId: record.createdByUserId,
    staffApprovedByUserId: record.staffApprovedByUserId,
    staffApprovedAt: record.staffApprovedAt ? record.staffApprovedAt.toISOString() : null,
    clientDecision: record.clientDecision,
    clientDecidedByUserId: record.clientDecidedByUserId,
    clientDecidedAt: record.clientDecidedAt ? record.clientDecidedAt.toISOString() : null,
    clientComment: record.clientComment,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export interface PlansUseCasesDeps {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  planRepository: PlanRepositoryPort;
  auditLog: AuditLogPort;
  findCampaignInOrg: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<CampaignRecord | null>;
  findLatestBriefInOrg: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<BriefRecord | null>;
}

export interface PlansUseCases {
  generatePlan(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    body: GeneratePlanRequest;
    requestId: string | null;
  }): Promise<PlanResponse>;

  listPlans(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
  }): Promise<ListPlansResponse>;

  getLatestPlan(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
  }): Promise<LatestPlanResponse>;

  getPlan(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    planId: string;
  }): Promise<PlanResponse>;

  listPlannerQueue(input: {
    actor: AuthenticatedIdentity;
    page: number;
    limit: number;
  }): Promise<PlannerQueueResponse>;
}

export function createPlansUseCases(deps: PlansUseCasesDeps): PlansUseCases {
  async function authorizeCampaignRead(
    actor: AuthenticatedIdentity,
    organisationId: string,
    campaignId: string,
  ) {
    const scope = await deps.authorizationEngine.authorizeOrganisation(
      actor,
      organisationId,
      'organisation:plans:read',
    );
    const campaign = await deps.findCampaignInOrg(scope, campaignId);
    if (!campaign) {
      throw new NotFoundError('Campaign not found');
    }
    return { scope, visibility: visibilityForScope(scope.accessRole) };
  }

  return {
    async generatePlan(input): Promise<PlanResponse> {
      const { campaignId } = input.body;
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runWithAdvisoryLock(campaignPlanLockKey(campaignId), async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:plans:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'plans.generate.rejected',
                outcome: 'rejected',
                targetType: 'campaign',
                targetId: campaignId,
                requestId: input.requestId,
                metadata: { organisationId: scope.organisationId, reason: 'STAFF_ONLY' },
              },
              new ForbiddenError('Only Alias staff may generate budget plans'),
            );
          }

          const campaign = await deps.findCampaignInOrg(scope, campaignId, tx);
          if (!campaign) {
            throw new NotFoundError('Campaign not found');
          }

          const latestBrief = await deps.findLatestBriefInOrg(scope, campaign.id, tx);
          if (latestBrief?.status !== 'approved') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'plans.generate.rejected',
                outcome: 'rejected',
                targetType: 'campaign',
                targetId: campaign.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'BRIEF_NOT_APPROVED',
                },
              },
              new ConflictError('Budget plan can only be generated after the brief is approved'),
            );
          }

          const existing = await deps.planRepository.findLatestByCampaign(
            scope,
            campaign.id,
            { visibility: 'all' },
            tx,
          );
          if (existing) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'plans.generate.rejected',
                outcome: 'rejected',
                targetType: 'budget_plan',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  campaignId: campaign.id,
                  reason: 'PLAN_ALREADY_EXISTS',
                },
              },
              new ConflictError('A budget plan already exists for this campaign'),
            );
          }

          const generated = generateDeterministicPlan({
            businessName: latestBrief.businessName,
            offer: latestBrief.offer,
            goal: latestBrief.goal,
            audienceAreas: latestBrief.audienceAreas,
            budget: latestBrief.budget,
            durationDays: latestBrief.durationDays,
          });

          const created = await deps.planRepository.createNextVersion(
            scope,
            {
              campaignId: campaign.id,
              status: 'staff_review',
              ...generated,
              createdByUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'plans.generated',
              outcome: 'success',
              targetType: 'budget_plan',
              targetId: created.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId: created.campaignId,
                version: created.version,
                totalPoisha: created.totalPoisha,
              },
            },
            tx,
          );

          return { plan: toBudgetPlanDto(created) };
        }),
      );
    },

    async listPlans(input): Promise<ListPlansResponse> {
      const { scope, visibility } = await authorizeCampaignRead(
        input.actor,
        input.organisationId,
        input.campaignId,
      );
      const records = await deps.planRepository.listByCampaign(scope, input.campaignId, {
        visibility,
      });
      return {
        items: records.map(toBudgetPlanDto),
        total: records.length,
      };
    },

    async getLatestPlan(input): Promise<LatestPlanResponse> {
      const { scope, visibility } = await authorizeCampaignRead(
        input.actor,
        input.organisationId,
        input.campaignId,
      );
      const record = await deps.planRepository.findLatestByCampaign(scope, input.campaignId, {
        visibility,
      });
      return { plan: record ? toBudgetPlanDto(record) : null };
    },

    async getPlan(input): Promise<PlanResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:plans:read',
      );
      const visibility = visibilityForScope(scope.accessRole);
      const record = await deps.planRepository.findById(scope, input.planId, { visibility });
      if (!record) {
        throw new NotFoundError('Budget plan not found');
      }
      return { plan: toBudgetPlanDto(record) };
    },

    async listPlannerQueue(input): Promise<PlannerQueueResponse> {
      const access = await deps.authorizationEngine.resolveAccessContext(input.actor);
      if (access.principalType !== 'admin') {
        throw new ForbiddenError('Only Alias staff may access the budget planner');
      }

      const orgIds = await deps.authorizationEngine.findAccessibleOrganisationIds(input.actor);
      const { items, total } = await deps.planRepository.listPlannerQueue(orgIds, {
        page: input.page,
        limit: input.limit,
      });
      const totalPages = total === 0 ? 0 : Math.ceil(total / input.limit);

      return {
        items: items.map((item) => ({
          organisation: item.organisation,
          campaign: {
            ...item.campaign,
            startedAt: item.campaign.startedAt.toISOString(),
          },
          brief: item.brief,
          plan: item.plan ? toBudgetPlanDto(item.plan) : null,
        })),
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages,
        },
      };
    },
  };
}
