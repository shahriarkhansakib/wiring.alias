import {
  type BudgetPlanDto,
  type GeneratePlanRequest,
  type LatestPlanResponse,
  type ListPlansResponse,
  type PlannerQueueResponse,
  type PlanResponse,
  RequestPlanChangesRequestSchema,
  type RequestPlanChangesResponse,
  type RunStage,
} from '@alias/contracts';
import {
  type AuditLogPort,
  AuditRejectedError,
  runWithRejectionAudit,
} from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type {
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationScope,
} from '../../authz/index.js';
import type { BriefRecord } from '../../briefs/index.js';
import { type CampaignRecord, POST_APPROVAL_CAMPAIGN_STAGE } from '../../campaigns/index.js';
import {
  generateDeterministicPlan,
  generateDeterministicPlanV2,
} from '../domain/plan-generator.js';
import type { PlanRepositoryPort } from '../domain/ports.js';
import {
  type ApprovePlanInput,
  type BudgetPlanRecord,
  isClientVisiblePlanStatus,
  type PlanVisibility,
  type RequestPlanChangesInput,
} from '../domain/types.js';

function actorTypeForScope(accessRole: OrganisationAccessRole): 'admin' | 'user' {
  return accessRole === 'platform_staff' ? 'admin' : 'user';
}

function rejectPlanAction(
  ctx: {
    actorUserId: string;
    actorType: 'admin' | 'user';
    organisationId: string;
    requestId: string | null;
  },
  action: string,
  targetType: 'campaign' | 'budget_plan',
  targetId: string,
  metadata: Record<string, unknown>,
  error: Error,
): AuditRejectedError {
  return new AuditRejectedError(
    {
      actorUserId: ctx.actorUserId,
      actorType: ctx.actorType,
      action,
      outcome: 'rejected',
      targetType,
      targetId,
      requestId: ctx.requestId,
      metadata: { organisationId: ctx.organisationId, ...metadata },
    },
    error,
  );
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
  updateCampaignStage: (
    scope: OrganisationScope,
    campaignId: string,
    stage: RunStage,
    tx?: TransactionContext,
  ) => Promise<CampaignRecord | null>;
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
    waitingForStaff?: boolean;
  }): Promise<PlannerQueueResponse>;

  approvePlan(input: ApprovePlanInput): Promise<PlanResponse>;

  requestPlanChanges(input: RequestPlanChangesInput): Promise<RequestPlanChangesResponse>;

  hasApprovedBudgetPlan(
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<boolean>;

  findApprovedBudgetPlan(
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<{ id: string; totalPoisha: number } | null>;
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
          const rejectCtx = {
            actorUserId: input.actor.userId,
            actorType,
            organisationId: scope.organisationId,
            requestId: input.requestId,
          };

          if (scope.accessRole !== 'platform_staff') {
            throw rejectPlanAction(
              rejectCtx,
              'plans.generate.rejected',
              'campaign',
              campaignId,
              { reason: 'STAFF_ONLY' },
              new ForbiddenError('Only Alias staff may generate budget plans'),
            );
          }

          const campaign = await deps.findCampaignInOrg(scope, campaignId, tx);
          if (!campaign) {
            throw new NotFoundError('Campaign not found');
          }

          const latestBrief = await deps.findLatestBriefInOrg(scope, campaign.id, tx);
          if (latestBrief?.status !== 'approved') {
            throw rejectPlanAction(
              rejectCtx,
              'plans.generate.rejected',
              'campaign',
              campaign.id,
              { reason: 'BRIEF_NOT_APPROVED' },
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
            throw rejectPlanAction(
              rejectCtx,
              'plans.generate.rejected',
              'budget_plan',
              existing.id,
              { campaignId: campaign.id, reason: 'PLAN_ALREADY_EXISTS' },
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
        waitingForStaff: input.waitingForStaff,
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

    async approvePlan(input): Promise<PlanResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:plans:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);
          const rejectCtx = {
            actorUserId: input.actor.userId,
            actorType,
            organisationId: scope.organisationId,
            requestId: input.requestId,
          };

          const existing = await deps.planRepository.findByIdForUpdate(scope, input.planId, tx);
          if (!existing) {
            throw new NotFoundError('Budget plan not found');
          }

          if (scope.accessRole === 'platform_staff') {
            if (existing.status !== 'staff_review') {
              throw rejectPlanAction(
                rejectCtx,
                'plans.approve.rejected',
                'budget_plan',
                existing.id,
                { currentStatus: existing.status, reason: 'INVALID_STATUS_FOR_STAFF_APPROVAL' },
                new ConflictError(
                  `Budget plan cannot be approved by staff in status "${existing.status}"`,
                ),
              );
            }

            const internalOnly = Boolean(input.internalOnly);
            const nextStatus = internalOnly ? 'staff_review' : 'client_review';
            const updated = await deps.planRepository.recordStaffApproval(
              scope,
              {
                planId: existing.id,
                staffApprovedByUserId: input.actor.userId,
                staffApprovedAt: new Date(),
                nextStatus,
                expectedCurrentStatus: 'staff_review',
              },
              tx,
            );
            if (!updated) {
              throw new ConflictError('Budget plan status changed concurrently');
            }

            await deps.auditLog.append(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'plans.staff_approved',
                outcome: 'success',
                targetType: 'budget_plan',
                targetId: updated.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  campaignId: updated.campaignId,
                  version: updated.version,
                  nextStatus,
                  internalOnly,
                },
              },
              tx,
            );

            return { plan: toBudgetPlanDto(updated) };
          }

          if (!isClientVisiblePlanStatus(existing.status)) {
            throw new NotFoundError('Budget plan not found');
          }

          if (input.internalOnly) {
            throw rejectPlanAction(
              rejectCtx,
              'plans.approve.rejected',
              'budget_plan',
              existing.id,
              { reason: 'STAFF_ONLY_INTERNAL_APPROVAL' },
              new ForbiddenError('Only Alias staff may perform internal budget plan approval'),
            );
          }

          if (existing.status !== 'client_review') {
            throw rejectPlanAction(
              rejectCtx,
              'plans.approve.rejected',
              'budget_plan',
              existing.id,
              { currentStatus: existing.status, reason: 'INVALID_STATUS_FOR_CLIENT_APPROVAL' },
              new ConflictError(
                `Budget plan cannot be approved by client in status "${existing.status}"`,
              ),
            );
          }

          const updated = await deps.planRepository.recordClientDecision(
            scope,
            {
              planId: existing.id,
              clientDecision: 'approved',
              clientDecidedByUserId: input.actor.userId,
              clientDecidedAt: new Date(),
              clientComment: null,
              expectedCurrentStatus: 'client_review',
            },
            tx,
          );
          if (!updated) {
            throw new ConflictError('Budget plan status changed concurrently');
          }

          const advancedCampaign = await deps.updateCampaignStage(
            scope,
            existing.campaignId,
            POST_APPROVAL_CAMPAIGN_STAGE.plan,
            tx,
          );
          if (!advancedCampaign) {
            throw new NotFoundError('Campaign not found');
          }

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'plans.client_approved',
              outcome: 'success',
              targetType: 'budget_plan',
              targetId: updated.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId: updated.campaignId,
                version: updated.version,
                nextStage: advancedCampaign.stage,
              },
            },
            tx,
          );

          return { plan: toBudgetPlanDto(updated) };
        }),
      );
    },

    async requestPlanChanges(input): Promise<RequestPlanChangesResponse> {
      const parsed = RequestPlanChangesRequestSchema.safeParse({ comment: input.comment });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? 'Change request comment is required',
        );
      }

      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:plans:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);
          const rejectCtx = {
            actorUserId: input.actor.userId,
            actorType,
            organisationId: scope.organisationId,
            requestId: input.requestId,
          };

          if (scope.accessRole === 'platform_staff') {
            throw rejectPlanAction(
              rejectCtx,
              'plans.request_changes.rejected',
              'budget_plan',
              input.planId,
              { reason: 'CLIENT_ONLY' },
              new ForbiddenError(
                'Only organisation owners or members may request budget plan changes',
              ),
            );
          }

          const existing = await deps.planRepository.findByIdForUpdate(scope, input.planId, tx);
          if (!existing || !isClientVisiblePlanStatus(existing.status)) {
            throw new NotFoundError('Budget plan not found');
          }

          if (existing.status !== 'client_review') {
            throw rejectPlanAction(
              rejectCtx,
              'plans.request_changes.rejected',
              'budget_plan',
              existing.id,
              { currentStatus: existing.status, reason: 'INVALID_STATUS_FOR_CHANGE_REQUEST' },
              new ConflictError(
                `Changes can only be requested on a budget plan in "client_review" status (got "${existing.status}")`,
              ),
            );
          }

          const updated = await deps.planRepository.recordClientDecision(
            scope,
            {
              planId: existing.id,
              clientDecision: 'changes_requested',
              clientDecidedByUserId: input.actor.userId,
              clientDecidedAt: new Date(),
              clientComment: parsed.data.comment,
              expectedCurrentStatus: 'client_review',
            },
            tx,
          );
          if (!updated) {
            throw new ConflictError('Budget plan status changed concurrently');
          }

          const latestBrief = await deps.findLatestBriefInOrg(scope, existing.campaignId, tx);
          if (latestBrief?.status !== 'approved') {
            throw new ConflictError(
              'Budget plan revision requires an approved brief for this campaign',
            );
          }

          const nextContent = generateDeterministicPlanV2({
            businessName: latestBrief.businessName,
            offer: latestBrief.offer,
            goal: latestBrief.goal,
            audienceAreas: latestBrief.audienceAreas,
            budget: latestBrief.budget,
            durationDays: latestBrief.durationDays,
            clientComment: parsed.data.comment,
          });

          const nextVersion = await deps.planRepository.createNextVersion(
            scope,
            {
              campaignId: existing.campaignId,
              status: 'staff_review',
              ...nextContent,
              createdByUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'plans.changes_requested',
              outcome: 'success',
              targetType: 'budget_plan',
              targetId: updated.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId: existing.campaignId,
                version: updated.version,
                nextVersionId: nextVersion.id,
                nextVersionNumber: nextVersion.version,
              },
            },
            tx,
          );

          return { plan: toBudgetPlanDto(updated) };
        }),
      );
    },

    hasApprovedBudgetPlan(scope, campaignId, tx) {
      return deps.planRepository.hasApprovedForCampaign(scope, campaignId, tx);
    },

    async findApprovedBudgetPlan(scope, campaignId, tx) {
      const plan = await deps.planRepository.findLatestApprovedByCampaign(scope, campaignId, tx);
      return plan ? { id: plan.id, totalPoisha: plan.totalPoisha } : null;
    },
  };
}
