import {
  type BriefDto,
  type BriefQueueResponse,
  type BriefResponse,
  KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH,
  type LatestBriefResponse,
  type ListBriefsResponse,
  normalizeClientFactsData,
  RequestBriefChangesRequestSchema,
  type RequestBriefChangesResponse,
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
import type {
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationScope,
} from '../../authz/index.js';
import {
  type CampaignRepositoryPort,
  POST_APPROVAL_CAMPAIGN_STAGE,
} from '../../campaigns/index.js';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from '../../facts/index.js';
import {
  findMissingRequiredBriefFacts,
  generateDeterministicBriefV1,
  generateDeterministicBriefV2,
} from '../domain/brief-generator.js';
import type { BriefRepositoryPort } from '../domain/ports.js';
import {
  type ApproveBriefInput,
  type BriefRecord,
  type BriefVisibility,
  type GenerateBriefInput,
  type GetBriefInput,
  type GetLatestBriefInput,
  isClientVisibleBriefStatus,
  type ListBriefQueueInput,
  type ListBriefsInput,
  type RequestBriefChangesInput,
} from '../domain/types.js';

function actorTypeForScope(accessRole: OrganisationAccessRole): 'admin' | 'user' {
  return accessRole === 'platform_staff' ? 'admin' : 'user';
}

function visibilityForScope(accessRole: OrganisationAccessRole): BriefVisibility {
  return accessRole === 'platform_staff' ? 'all' : 'client_visible';
}

function campaignBriefLockKey(campaignId: string): bigint {
  const hex = campaignId.replace(/-/g, '').slice(0, 15);
  return hex.length > 0 ? BigInt(`0x${hex}`) : 1n;
}

function buildApprovedBriefKnowledgeStatement(brief: BriefRecord): string {
  const raw = `Approved campaign brief v${brief.version} for ${brief.businessName}: ${brief.offer}. Goal: ${brief.goal}.`;
  if (raw.length <= KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH) {
    return raw;
  }
  return `${raw.slice(0, KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH - 1).trimEnd()}…`;
}

function toBriefDto(record: BriefRecord): BriefDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    campaignId: record.campaignId,
    version: record.version,
    status: record.status,
    businessName: record.businessName,
    offer: record.offer,
    goal: record.goal,
    audience: {
      areas: [...record.audienceAreas],
      ageRange: {
        min: record.audienceAgeMin,
        max: record.audienceAgeMax,
      },
      interests: [...record.audienceInterests],
    },
    budget: record.budget,
    durationDays: record.durationDays,
    keyMessage: record.keyMessage,
    tone: record.tone,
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

export interface BriefsUseCases {
  listBriefQueue(input: ListBriefQueueInput): Promise<BriefQueueResponse>;
  getBrief(input: GetBriefInput): Promise<BriefResponse>;
  getLatestBrief(input: GetLatestBriefInput): Promise<LatestBriefResponse>;
  listBriefs(input: ListBriefsInput): Promise<ListBriefsResponse>;
  generateBrief(input: GenerateBriefInput): Promise<BriefResponse>;
  approveBrief(input: ApproveBriefInput): Promise<BriefResponse>;
  requestBriefChanges(input: RequestBriefChangesInput): Promise<RequestBriefChangesResponse>;
}

export function createBriefsUseCases(deps: {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  briefRepository: BriefRepositoryPort;
  campaignRepository: CampaignRepositoryPort;
  clientFactsRepository: ClientFactsRepositoryPort;
  knowledgeFactsRepository: KnowledgeFactsRepositoryPort;
  auditLog: AuditLogPort;
  findOrganisationByScope?: (
    scope: OrganisationScope,
    tx?: TransactionContext,
  ) => Promise<{ name: string } | null>;
}): BriefsUseCases {
  async function loadDeterministicFactContext(scope: OrganisationScope, tx: TransactionContext) {
    const factsRecord = await deps.clientFactsRepository.findByOrganisation(scope, tx);
    const clientFacts = factsRecord
      ? normalizeClientFactsData(scope.organisationId, factsRecord.data)
      : null;
    const knowledge = await deps.knowledgeFactsRepository.listByOrganisation(
      scope,
      { page: 1, limit: 50 },
      tx,
    );
    const organisation = deps.findOrganisationByScope
      ? await deps.findOrganisationByScope(scope, tx)
      : null;

    return {
      organisationName: organisation?.name ?? null,
      clientFacts,
      knowledgeFacts: knowledge.items,
    };
  }

  return {
    async listBriefQueue(input: ListBriefQueueInput): Promise<BriefQueueResponse> {
      await deps.authorizationEngine.requirePlatformAccess(input.actor, 'platform:status:read');
      const accessibleIds = await deps.authorizationEngine.findAccessibleOrganisationIds(
        input.actor,
      );
      if (!deps.briefRepository.listBriefQueue) {
        return {
          items: [],
          pagination: { page: input.page, limit: input.limit, total: 0, totalPages: 0 },
        };
      }
      const { items, total } = await deps.briefRepository.listBriefQueue(accessibleIds, {
        page: input.page,
        limit: input.limit,
      });
      return {
        items: items.map((item) => ({
          organisation: item.organisation,
          campaign: {
            ...item.campaign,
            startedAt: item.campaign.startedAt.toISOString(),
          },
          brief: {
            ...item.brief,
            updatedAt: item.brief.updatedAt.toISOString(),
          },
        })),
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },

    async getBrief(input: GetBriefInput): Promise<BriefResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:briefs:read',
      );
      const visibility = visibilityForScope(scope.accessRole);
      const record = await deps.briefRepository.findById(scope, input.briefId, { visibility });
      if (!record) {
        throw new NotFoundError('Brief not found');
      }
      return { brief: toBriefDto(record) };
    },

    async getLatestBrief(input: GetLatestBriefInput): Promise<LatestBriefResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:briefs:read',
      );
      const campaign = await deps.campaignRepository.findById(scope, input.campaignId);
      if (!campaign) {
        throw new NotFoundError('Campaign not found');
      }
      const visibility = visibilityForScope(scope.accessRole);
      const record = await deps.briefRepository.findLatestByCampaign(scope, input.campaignId, {
        visibility,
      });
      return { brief: record ? toBriefDto(record) : null };
    },

    async listBriefs(input: ListBriefsInput): Promise<ListBriefsResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:briefs:read',
      );
      const campaign = await deps.campaignRepository.findById(scope, input.campaignId);
      if (!campaign) {
        throw new NotFoundError('Campaign not found');
      }
      const visibility = visibilityForScope(scope.accessRole);
      const records = await deps.briefRepository.listByCampaign(scope, input.campaignId, {
        visibility,
      });
      return {
        items: records.map(toBriefDto),
        total: records.length,
      };
    },

    async generateBrief(input: GenerateBriefInput): Promise<BriefResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runWithAdvisoryLock(campaignBriefLockKey(input.campaignId), async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:briefs:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.generate.rejected',
                outcome: 'rejected',
                targetType: 'campaign',
                targetId: input.campaignId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_ONLY',
                },
              },
              new ForbiddenError('Only Alias staff may generate briefs'),
            );
          }

          const campaign = await deps.campaignRepository.findById(scope, input.campaignId, tx);
          if (!campaign) {
            throw new NotFoundError('Campaign not found');
          }

          if (campaign.stage !== 'brief') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.generate.rejected',
                outcome: 'rejected',
                targetType: 'campaign',
                targetId: campaign.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  stage: campaign.stage,
                  reason: 'INVALID_CAMPAIGN_STAGE',
                },
              },
              new ConflictError(
                `Brief can only be generated when campaign is in "brief" stage (got "${campaign.stage}")`,
              ),
            );
          }

          const existing = await deps.briefRepository.findLatestByCampaign(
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
                action: 'briefs.generate.rejected',
                outcome: 'rejected',
                targetType: 'brief',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  campaignId: campaign.id,
                  reason: 'BRIEF_ALREADY_EXISTS',
                },
              },
              new ConflictError('A brief already exists for this campaign'),
            );
          }

          const context = await loadDeterministicFactContext(scope, tx);
          const missingFacts = findMissingRequiredBriefFacts(context.clientFacts);
          if (missingFacts.length > 0) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.generate.rejected',
                outcome: 'rejected',
                targetType: 'campaign',
                targetId: campaign.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'MISSING_REQUIRED_FACTS',
                  missingFacts: missingFacts.map((item) => item.key),
                },
              },
              new ConflictError(
                'Required client facts are missing before generating a brief.',
                'CONFLICT',
                missingFacts.map((item) => ({
                  path: item.key,
                  code: 'MISSING_REQUIRED_FACT',
                  message: item.message,
                })),
              ),
            );
          }

          const content = generateDeterministicBriefV1(context);

          const created = await deps.briefRepository.createNextVersion(
            scope,
            {
              campaignId: campaign.id,
              status: 'staff_review',
              ...content,
              createdByUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'briefs.generated',
              outcome: 'success',
              targetType: 'brief',
              targetId: created.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId: campaign.id,
                version: created.version,
                status: created.status,
              },
            },
            tx,
          );

          return { brief: toBriefDto(created) };
        }),
      );
    },

    async approveBrief(input: ApproveBriefInput): Promise<BriefResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:briefs:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          const existing = await deps.briefRepository.findByIdForUpdate(scope, input.briefId, tx);
          if (!existing) {
            throw new NotFoundError('Brief not found');
          }

          if (scope.accessRole === 'platform_staff') {
            if (existing.status !== 'staff_review') {
              throw new AuditRejectedError(
                {
                  actorUserId: input.actor.userId,
                  actorType,
                  action: 'briefs.approve.rejected',
                  outcome: 'rejected',
                  targetType: 'brief',
                  targetId: existing.id,
                  requestId: input.requestId,
                  metadata: {
                    organisationId: scope.organisationId,
                    currentStatus: existing.status,
                    reason: 'INVALID_STATUS_FOR_STAFF_APPROVAL',
                  },
                },
                new ConflictError(
                  `Brief cannot be approved by staff in status "${existing.status}"`,
                ),
              );
            }

            const internalOnly = Boolean(input.internalOnly);
            const nextStatus = internalOnly ? 'staff_review' : 'client_review';
            const updated = await deps.briefRepository.recordStaffApproval(
              scope,
              {
                briefId: existing.id,
                staffApprovedByUserId: input.actor.userId,
                staffApprovedAt: new Date(),
                nextStatus,
                expectedCurrentStatus: 'staff_review',
              },
              tx,
            );
            if (!updated) {
              throw new ConflictError('Brief status changed concurrently');
            }

            await deps.auditLog.append(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.staff_approved',
                outcome: 'success',
                targetType: 'brief',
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

            return { brief: toBriefDto(updated) };
          }

          if (!isClientVisibleBriefStatus(existing.status)) {
            throw new NotFoundError('Brief not found');
          }

          if (input.internalOnly) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.approve.rejected',
                outcome: 'rejected',
                targetType: 'brief',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_ONLY_INTERNAL_APPROVAL',
                },
              },
              new ForbiddenError('Only Alias staff may perform internal brief approval'),
            );
          }

          if (existing.status !== 'client_review') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.approve.rejected',
                outcome: 'rejected',
                targetType: 'brief',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  currentStatus: existing.status,
                  reason: 'INVALID_STATUS_FOR_CLIENT_APPROVAL',
                },
              },
              new ConflictError(
                `Brief cannot be approved by client in status "${existing.status}"`,
              ),
            );
          }

          const updated = await deps.briefRepository.recordClientDecision(
            scope,
            {
              briefId: existing.id,
              clientDecision: 'approved',
              clientDecidedByUserId: input.actor.userId,
              clientDecidedAt: new Date(),
              clientComment: null,
              expectedCurrentStatus: 'client_review',
            },
            tx,
          );
          if (!updated) {
            throw new ConflictError('Brief status changed concurrently');
          }

          const advancedCampaign = await deps.campaignRepository.updateStage(
            scope,
            existing.campaignId,
            POST_APPROVAL_CAMPAIGN_STAGE.brief,
            tx,
          );
          if (!advancedCampaign) {
            throw new NotFoundError('Campaign not found');
          }

          await deps.knowledgeFactsRepository.create(
            scope,
            {
              campaignId: existing.campaignId,
              statement: buildApprovedBriefKnowledgeStatement(updated),
              source: 'brief',
              createdByUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'briefs.client_approved',
              outcome: 'success',
              targetType: 'brief',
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

          return { brief: toBriefDto(updated) };
        }),
      );
    },

    async requestBriefChanges(
      input: RequestBriefChangesInput,
    ): Promise<RequestBriefChangesResponse> {
      const parsed = RequestBriefChangesRequestSchema.safeParse({ comment: input.comment });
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
            'organisation:briefs:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole === 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.request_changes.rejected',
                outcome: 'rejected',
                targetType: 'brief',
                targetId: input.briefId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'CLIENT_ONLY',
                },
              },
              new ForbiddenError('Only organisation owners or members may request brief changes'),
            );
          }

          const existing = await deps.briefRepository.findByIdForUpdate(scope, input.briefId, tx);
          if (!existing || !isClientVisibleBriefStatus(existing.status)) {
            throw new NotFoundError('Brief not found');
          }

          if (existing.status !== 'client_review') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'briefs.request_changes.rejected',
                outcome: 'rejected',
                targetType: 'brief',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  currentStatus: existing.status,
                  reason: 'INVALID_STATUS_FOR_CHANGE_REQUEST',
                },
              },
              new ConflictError(
                `Changes can only be requested on a brief in "client_review" status (got "${existing.status}")`,
              ),
            );
          }

          const updated = await deps.briefRepository.recordClientDecision(
            scope,
            {
              briefId: existing.id,
              clientDecision: 'changes_requested',
              clientDecidedByUserId: input.actor.userId,
              clientDecidedAt: new Date(),
              clientComment: parsed.data.comment,
              expectedCurrentStatus: 'client_review',
            },
            tx,
          );
          if (!updated) {
            throw new ConflictError('Brief status changed concurrently');
          }

          const context = await loadDeterministicFactContext(scope, tx);
          const v2Content = generateDeterministicBriefV2({
            ...context,
            previousBrief: {
              businessName: existing.businessName,
              offer: existing.offer,
              goal: existing.goal,
              audienceAreas: [...existing.audienceAreas],
              audienceAgeMin: existing.audienceAgeMin,
              audienceAgeMax: existing.audienceAgeMax,
              audienceInterests: [...existing.audienceInterests],
              budget: existing.budget,
              durationDays: existing.durationDays,
              keyMessage: existing.keyMessage,
              tone: existing.tone,
            },
            clientComment: parsed.data.comment,
          });

          const nextVersion = await deps.briefRepository.createNextVersion(
            scope,
            {
              campaignId: existing.campaignId,
              status: 'staff_review',
              ...v2Content,
              createdByUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'briefs.changes_requested',
              outcome: 'success',
              targetType: 'brief',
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

          return {
            brief: toBriefDto(updated),
            nextVersion: toBriefDto(nextVersion),
          };
        }),
      );
    },
  };
}
