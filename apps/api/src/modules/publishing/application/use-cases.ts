import type {
  ApiAnalyticsOverviewResponse,
  ApiCampaignMetricsResponse,
  ApiMetaConnectionResponse,
  ApiPostAnalyticsResponse,
  ApiPublishedCampaignResponse,
  ApiPublishedPostResponse,
  ConnectMetaRequest,
  CreatePublishedPostRequest,
  PublishCampaignRequest,
  PublishingQueueItem,
  PublishingQueueMissingReason,
  PublishingQueueQuery,
  PublishingQueueResponse,
  PublishingQueueStatus,
  RecordCampaignResultsRequest,
  RunStage,
  UpdateCampaignResultsRequest,
} from '@alias/contracts';
import { RESULTS_CHANGED_BY_OTHERS, RESULTS_PERIOD_OVERLAPS } from '@alias/contracts';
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
import { generateId } from '../../../shared/id.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import { POST_APPROVAL_CAMPAIGN_STAGE } from '../../campaigns/index.js';
import type { PublishingRepositoryPort } from '../domain/ports.js';
import {
  buildResultsSummary,
  type CampaignMetricsSnapshotRecord,
  calculateCtr,
  calculateEngagementRate,
  isAllowedPostImageUrl,
  type MetaConnectionRecord,
  type MetaPlatform,
  type PostAnalyticsRecord,
  PUBLISHED_POST_CONTENT_MAX_LENGTH,
  type PublishedCampaignRecord,
  type PublishedPostRecord,
  type PublishingQueueItemRecord,
  periodsOverlap,
} from '../domain/types.js';

export interface PublishingUseCasesDeps {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  publishingRepository: PublishingRepositoryPort;
  auditLog: AuditLogPort;
  findCampaignInOrganisation: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<{ id: string; name: string; stage: RunStage } | null>;
  updateCampaignStage: (
    scope: OrganisationScope,
    campaignId: string,
    stage: RunStage,
    tx?: TransactionContext,
    expectedStages?: readonly RunStage[],
  ) => Promise<{ id: string; stage: RunStage } | null>;
  findCreativeSetStatus: (
    scope: OrganisationScope,
    campaignId: string,
    creativeSetId: string,
    tx?: TransactionContext,
  ) => Promise<string | null>;
  findApprovedBudgetPlan: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<{ id: string; totalPoisha: number } | null>;
}

const ALLOWED_PUBLISH_FROM_STAGES: readonly RunStage[] = ['publishing', 'creatives'];

function campaignPublishLockKey(campaignId: string): bigint {
  const hex = campaignId.replace(/-/g, '').slice(0, 15);
  return hex.length > 0 ? BigInt(`0x${hex}`) : 1n;
}

function actorTypeForScope(scope: OrganisationScope): 'admin' | 'user' {
  return scope.accessRole === 'platform_staff' ? 'admin' : 'user';
}

function rejectPublishingAction(
  scope: OrganisationScope,
  action: string,
  targetType: 'organisation' | 'campaign' | 'published_campaign',
  targetId: string,
  requestId: string | null,
  metadata: Record<string, unknown>,
  error: Error,
): AuditRejectedError {
  return new AuditRejectedError(
    {
      actorUserId: scope.actorUserId,
      actorType: actorTypeForScope(scope),
      action,
      outcome: 'rejected',
      targetType,
      targetId,
      requestId,
      metadata: { organisationId: scope.organisationId, ...metadata },
    },
    error,
  );
}

function canManageMetaForScope(scope: OrganisationScope): boolean {
  return scope.accessRole === 'owner' || scope.accessRole === 'platform_staff';
}

function toMetaConnectionResponse(
  organisationId: string,
  row: MetaConnectionRecord | null,
  canManage: boolean,
): ApiMetaConnectionResponse {
  if (!row || row.status === 'not_connected') {
    return {
      organisationId,
      status: 'not_connected',
      adAccountName: null,
      adAccountId: null,
      pageName: null,
      connectedByUserId: null,
      connectedAt: null,
      canManage,
    };
  }
  return {
    organisationId: row.organisationId,
    status: 'connected',
    adAccountName: row.adAccountName,
    adAccountId: row.adAccountId,
    pageName: row.pageName,
    connectedByUserId: row.connectedByUserId,
    connectedAt: row.connectedAt ? row.connectedAt.toISOString() : null,
    canManage,
  };
}

function toPublishedCampaignResponse(row: PublishedCampaignRecord): ApiPublishedCampaignResponse {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    creativeSetId: row.creativeSetId,
    name: row.name,
    status: row.status,
    budgetPoisha: row.budgetPoisha,
    publishedByUserId: row.publishedByUserId,
    publishedAt: row.publishedAt.toISOString(),
  };
}

function toPublishingQueueItem(row: PublishingQueueItemRecord): PublishingQueueItem {
  const missing: PublishingQueueMissingReason[] = [];
  if (row.meta.status !== 'connected') {
    missing.push('meta_not_connected');
  }
  if (row.creativeSet?.status !== 'approved') {
    missing.push('creative_set_not_approved');
  }
  if (!row.approvedPlan) {
    missing.push('budget_plan_not_approved');
  }

  let queueStatus: PublishingQueueStatus;
  if (row.publishedCampaign) {
    queueStatus = row.publishedCampaign.status;
  } else if (missing.length === 0) {
    queueStatus = 'ready_to_publish';
  } else if (missing.length === 1 && missing[0] === 'meta_not_connected') {
    queueStatus = 'waiting_for_meta';
  } else {
    queueStatus = 'blocked';
  }

  return {
    organisation: row.organisation,
    campaign: {
      id: row.campaign.id,
      number: row.campaign.number,
      name: row.campaign.name,
      stage: row.campaign.stage as RunStage,
      startedAt: row.campaign.startedAt.toISOString(),
    },
    meta: row.meta,
    creativeSet: row.creativeSet,
    approvedPlan: row.approvedPlan,
    publishedCampaign: row.publishedCampaign
      ? toPublishedCampaignResponse(row.publishedCampaign)
      : null,
    queueStatus,
    missing,
  };
}

function toPublishedPostResponse(row: PublishedPostRecord): ApiPublishedPostResponse {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    platform: row.platform,
    content: row.content,
    imageUrl: row.imageUrl,
    status: row.status,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
  };
}

function toPostAnalyticsResponse(row: PostAnalyticsRecord): ApiPostAnalyticsResponse {
  return {
    postId: row.postId,
    organisationId: row.organisationId,
    platform: row.platform,
    impressions: row.impressions,
    reach: row.reach,
    likes: row.likes,
    comments: row.comments,
    shares: row.shares,
    clicks: row.clicks,
    engagementRate: calculateEngagementRate(row),
    timeline: row.timeline.map((point) => ({
      ...point,
      engagementRate: calculateEngagementRate(point),
    })),
  };
}

/** One insight per recorded period, built from its numbers (D14: clients get the summary only). */
function toInsightResponse(row: CampaignMetricsSnapshotRecord, isStaff: boolean) {
  const summary = {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    summary: buildResultsSummary(row),
    createdAt: row.createdAt.toISOString(),
  };
  // Staff-only analysis. Empty until something real writes it: no invented findings.
  return isStaff ? { ...summary, findings: [], recommendations: [] } : summary;
}

/** The numbers of one period, as written to the audit log. */
function resultsForAudit(row: {
  periodFrom: Date;
  periodTo: Date;
  spendPoisha: number;
  impressions: number;
  clicks: number;
  messages: number;
}) {
  return {
    periodFrom: row.periodFrom.toISOString(),
    periodTo: row.periodTo.toISOString(),
    spendPoisha: row.spendPoisha,
    impressions: row.impressions,
    clicks: row.clicks,
    messages: row.messages,
  };
}

function toMetricsResponse(row: CampaignMetricsSnapshotRecord): ApiCampaignMetricsResponse {
  const cpcPoisha = row.clicks > 0 ? Math.round(row.spendPoisha / row.clicks) : 0;
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    periodFrom: row.periodFrom.toISOString(),
    periodTo: row.periodTo.toISOString(),
    spendPoisha: row.spendPoisha,
    impressions: row.impressions,
    clicks: row.clicks,
    messages: row.messages,
    ctr: calculateCtr(row),
    cpcPoisha,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function requireStaff(scope: OrganisationScope): void {
  if (scope.accessRole !== 'platform_staff') {
    throw new ForbiddenError('Only Alias staff may perform this action.');
  }
}

export function createPublishingUseCases(deps: PublishingUseCasesDeps) {
  const {
    unitOfWork,
    authorizationEngine,
    publishingRepository,
    auditLog,
    findCampaignInOrganisation,
    updateCampaignStage,
    findCreativeSetStatus,
    findApprovedBudgetPlan,
  } = deps;

  /**
   * Runs one change to a campaign's results: staff only, published campaigns only, and one change
   * at a time per campaign, so two people saving at once can't get past the overlap check.
   */
  async function changeResults<T>(
    identity: AuthenticatedIdentity,
    organisationId: string,
    campaignId: string,
    requestId: string | null,
    change: (
      context: { scope: OrganisationScope; stage: RunStage },
      tx: TransactionContext,
    ) => Promise<T>,
  ): Promise<T> {
    return runWithRejectionAudit(auditLog, () =>
      unitOfWork.runWithAdvisoryLock(campaignPublishLockKey(campaignId), async (tx) => {
        const scope = await authorizationEngine.authorizeOrganisation(
          identity,
          organisationId,
          'organisation:publishing:write',
          tx,
        );
        const reject = (reason: string, error: Error) =>
          rejectPublishingAction(
            scope,
            'publishing.results.rejected',
            'campaign',
            campaignId,
            requestId,
            { reason },
            error,
          );
        if (scope.accessRole !== 'platform_staff') {
          throw reject(
            'STAFF_ONLY',
            new ForbiddenError('Only Alias staff may perform this action.'),
          );
        }

        const campaign = await findCampaignInOrganisation(scope, campaignId, tx);
        if (!campaign) throw new NotFoundError('Campaign not found');

        const published = await publishingRepository.findPublishedCampaignByCampaignId(
          scope.organisationId,
          campaignId,
          tx,
        );
        if (!published) {
          throw reject(
            'NOT_PUBLISHED',
            new ConflictError('Campaign must be published before recording results.'),
          );
        }
        return change({ scope, stage: campaign.stage }, tx);
      }),
    );
  }

  async function requireResult(
    scope: OrganisationScope,
    campaignId: string,
    resultId: string,
    tx: TransactionContext,
  ): Promise<CampaignMetricsSnapshotRecord> {
    const rows = await publishingRepository.listMetricsByCampaign(
      scope.organisationId,
      campaignId,
      tx,
    );
    const row = rows.find((item) => item.id === resultId);
    if (!row) throw new NotFoundError('Results not found');
    return row;
  }

  /** Two periods that share a day would count that day twice. */
  async function refuseOverlap(
    scope: OrganisationScope,
    campaignId: string,
    period: { periodFrom: Date; periodTo: Date },
    ignoredResultId: string | null,
    tx: TransactionContext,
  ): Promise<void> {
    const rows = await publishingRepository.listMetricsByCampaign(
      scope.organisationId,
      campaignId,
      tx,
    );
    const other = rows.find((row) => row.id !== ignoredResultId && periodsOverlap(row, period));
    if (!other) return;
    const from = other.periodFrom.toISOString().slice(0, 10);
    const to = other.periodTo.toISOString().slice(0, 10);
    throw new ConflictError(
      `These dates overlap the results already recorded for ${from} to ${to}.`,
      'CONFLICT',
      [
        {
          path: 'periodFrom',
          code: RESULTS_PERIOD_OVERLAPS,
          message: `Overlaps ${from} to ${to}.`,
        },
      ],
    );
  }

  async function appendResultsAudit(
    scope: OrganisationScope,
    action: string,
    result: CampaignMetricsSnapshotRecord,
    requestId: string | null,
    metadata: Record<string, unknown>,
    tx: TransactionContext,
  ): Promise<void> {
    await auditLog.append(
      {
        actorUserId: scope.actorUserId,
        actorType: 'admin',
        action,
        outcome: 'success',
        targetType: 'campaign_metrics',
        targetId: result.id,
        requestId,
        metadata: {
          organisationId: scope.organisationId,
          campaignId: result.campaignId,
          ...metadata,
        },
      },
      tx,
    );
  }

  return {
    async getMetaConnection(
      identity: AuthenticatedIdentity,
      organisationId: string,
    ): Promise<ApiMetaConnectionResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const row = await publishingRepository.findMetaConnectionByOrganisation(scope.organisationId);
      return toMetaConnectionResponse(scope.organisationId, row, canManageMetaForScope(scope));
    },

    async connectMeta(
      identity: AuthenticatedIdentity,
      organisationId: string,
      input: ConnectMetaRequest,
      requestId: string | null = null,
    ): Promise<ApiMetaConnectionResponse> {
      return runWithRejectionAudit(auditLog, () =>
        unitOfWork.runInTransaction(async (tx) => {
          const scope = await authorizationEngine.authorizeOrganisation(
            identity,
            organisationId,
            'organisation:publishing:write',
            tx,
          );
          if (scope.accessRole !== 'platform_staff' && scope.accessRole !== 'owner') {
            throw rejectPublishingAction(
              scope,
              'publishing.meta_connect.rejected',
              'organisation',
              scope.organisationId,
              requestId,
              { reason: 'OWNER_OR_STAFF_ONLY' },
              new ForbiddenError(
                'Only organisation owners or Alias staff may manage Meta connections.',
              ),
            );
          }

          const saved = await publishingRepository.upsertMetaConnection(
            {
              id: generateId(),
              organisationId: scope.organisationId,
              status: 'connected',
              adAccountName: input.adAccountName,
              adAccountId: input.adAccountId,
              pageName: input.pageName,
              connectedByUserId: identity.userId,
              connectedAt: new Date(),
            },
            tx,
          );

          await auditLog.append(
            {
              actorUserId: identity.userId,
              actorType: actorTypeForScope(scope),
              action: 'publishing.meta_connected',
              outcome: 'success',
              targetType: 'meta_connection',
              targetId: saved.id,
              requestId,
              metadata: {
                organisationId: scope.organisationId,
                adAccountId: saved.adAccountId,
                pageName: saved.pageName,
              },
            },
            tx,
          );

          return toMetaConnectionResponse(
            scope.organisationId,
            saved,
            canManageMetaForScope(scope),
          );
        }),
      );
    },

    async disconnectMeta(
      identity: AuthenticatedIdentity,
      organisationId: string,
      requestId: string | null = null,
    ): Promise<ApiMetaConnectionResponse> {
      return runWithRejectionAudit(auditLog, () =>
        unitOfWork.runInTransaction(async (tx) => {
          const scope = await authorizationEngine.authorizeOrganisation(
            identity,
            organisationId,
            'organisation:publishing:write',
            tx,
          );
          if (scope.accessRole !== 'platform_staff' && scope.accessRole !== 'owner') {
            throw rejectPublishingAction(
              scope,
              'publishing.meta_disconnect.rejected',
              'organisation',
              scope.organisationId,
              requestId,
              { reason: 'OWNER_OR_STAFF_ONLY' },
              new ForbiddenError(
                'Only organisation owners or Alias staff may manage Meta connections.',
              ),
            );
          }

          const saved = await publishingRepository.upsertMetaConnection(
            {
              id: generateId(),
              organisationId: scope.organisationId,
              status: 'not_connected',
              adAccountName: null,
              adAccountId: null,
              pageName: null,
              connectedByUserId: null,
              connectedAt: null,
            },
            tx,
          );

          await auditLog.append(
            {
              actorUserId: identity.userId,
              actorType: actorTypeForScope(scope),
              action: 'publishing.meta_disconnected',
              outcome: 'success',
              targetType: 'meta_connection',
              targetId: saved.id,
              requestId,
              metadata: { organisationId: scope.organisationId },
            },
            tx,
          );

          return toMetaConnectionResponse(
            scope.organisationId,
            saved,
            canManageMetaForScope(scope),
          );
        }),
      );
    },

    async listPublishingQueue(
      identity: AuthenticatedIdentity,
      query: PublishingQueueQuery = { page: 1, limit: 20 },
    ): Promise<PublishingQueueResponse> {
      const access = await authorizationEngine.resolveAccessContext(identity);
      if (access.principalType !== 'admin') {
        throw new ForbiddenError('Only Alias staff may access the publishing queue.');
      }
      const organisationIds = await authorizationEngine.findAccessibleOrganisationIds(identity);
      const result = await publishingRepository.listPublishingQueue(organisationIds, {
        page: query.page,
        limit: query.limit,
        readyToPublish: query.readyToPublish,
      });
      return {
        items: result.items.map(toPublishingQueueItem),
        pagination: {
          page: query.page,
          limit: query.limit,
          total: result.total,
          totalPages: result.total === 0 ? 0 : Math.ceil(result.total / query.limit),
        },
      };
    },

    async pauseCampaign(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      requestId: string | null = null,
    ): Promise<ApiPublishedCampaignResponse> {
      return runWithRejectionAudit(auditLog, () =>
        unitOfWork.runInTransaction(async (tx) => {
          const scope = await authorizationEngine.authorizeOrganisation(
            identity,
            organisationId,
            'organisation:publishing:write',
            tx,
          );
          if (scope.accessRole !== 'platform_staff' && scope.accessRole !== 'owner') {
            throw rejectPublishingAction(
              scope,
              'publishing.pause.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'OWNER_OR_STAFF_ONLY' },
              new ForbiddenError('Only organisation owners or Alias staff may pause campaigns.'),
            );
          }

          const published = await publishingRepository.findPublishedCampaignByCampaignId(
            scope.organisationId,
            campaignId,
            tx,
          );
          if (!published) {
            throw new NotFoundError('Published campaign not found');
          }

          if (published.status !== 'live') {
            throw rejectPublishingAction(
              scope,
              'publishing.pause.rejected',
              'published_campaign',
              published.id,
              requestId,
              {
                campaignId,
                status: published.status,
                reason: 'INVALID_STATUS_FOR_PAUSE',
              },
              new ConflictError(`Campaign cannot be paused from status ${published.status}.`),
            );
          }

          const updated = await publishingRepository.updatePublishedCampaignStatus(
            scope.organisationId,
            campaignId,
            ['live'],
            'paused',
            tx,
          );
          if (!updated) {
            throw new ConflictError('Published campaign status changed concurrently.');
          }

          await auditLog.append(
            {
              actorUserId: identity.userId,
              actorType: actorTypeForScope(scope),
              action: 'publishing.campaign_paused',
              outcome: 'success',
              targetType: 'published_campaign',
              targetId: updated.id,
              requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId,
                previousStatus: published.status,
                status: updated.status,
              },
            },
            tx,
          );

          return toPublishedCampaignResponse(updated);
        }),
      );
    },

    async resumeCampaign(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      requestId: string | null = null,
    ): Promise<ApiPublishedCampaignResponse> {
      return runWithRejectionAudit(auditLog, () =>
        unitOfWork.runInTransaction(async (tx) => {
          const scope = await authorizationEngine.authorizeOrganisation(
            identity,
            organisationId,
            'organisation:publishing:write',
            tx,
          );
          if (scope.accessRole !== 'platform_staff' && scope.accessRole !== 'owner') {
            throw rejectPublishingAction(
              scope,
              'publishing.resume.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'OWNER_OR_STAFF_ONLY' },
              new ForbiddenError('Only organisation owners or Alias staff may resume campaigns.'),
            );
          }

          const published = await publishingRepository.findPublishedCampaignByCampaignId(
            scope.organisationId,
            campaignId,
            tx,
          );
          if (!published) {
            throw new NotFoundError('Published campaign not found');
          }

          if (published.status !== 'paused') {
            throw rejectPublishingAction(
              scope,
              'publishing.resume.rejected',
              'published_campaign',
              published.id,
              requestId,
              {
                campaignId,
                status: published.status,
                reason: 'INVALID_STATUS_FOR_RESUME',
              },
              new ConflictError(`Campaign cannot be resumed from status ${published.status}.`),
            );
          }

          const updated = await publishingRepository.updatePublishedCampaignStatus(
            scope.organisationId,
            campaignId,
            ['paused'],
            'live',
            tx,
          );
          if (!updated) {
            throw new ConflictError('Published campaign status changed concurrently.');
          }

          await auditLog.append(
            {
              actorUserId: identity.userId,
              actorType: actorTypeForScope(scope),
              action: 'publishing.campaign_resumed',
              outcome: 'success',
              targetType: 'published_campaign',
              targetId: updated.id,
              requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId,
                previousStatus: published.status,
                status: updated.status,
              },
            },
            tx,
          );

          return toPublishedCampaignResponse(updated);
        }),
      );
    },

    async endCampaign(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      requestId: string | null = null,
    ): Promise<ApiPublishedCampaignResponse> {
      return runWithRejectionAudit(auditLog, () =>
        unitOfWork.runInTransaction(async (tx) => {
          const scope = await authorizationEngine.authorizeOrganisation(
            identity,
            organisationId,
            'organisation:publishing:write',
            tx,
          );
          if (scope.accessRole !== 'platform_staff') {
            throw rejectPublishingAction(
              scope,
              'publishing.end.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'STAFF_ONLY' },
              new ForbiddenError('Only Alias staff may end campaigns.'),
            );
          }

          const published = await publishingRepository.findPublishedCampaignByCampaignId(
            scope.organisationId,
            campaignId,
            tx,
          );
          if (!published) {
            throw new NotFoundError('Published campaign not found');
          }

          if (published.status === 'ended') {
            throw rejectPublishingAction(
              scope,
              'publishing.end.rejected',
              'published_campaign',
              published.id,
              requestId,
              {
                campaignId,
                status: published.status,
                reason: 'ALREADY_ENDED',
              },
              new ConflictError('Campaign has already ended.'),
            );
          }

          const updated = await publishingRepository.updatePublishedCampaignStatus(
            scope.organisationId,
            campaignId,
            ['live', 'paused'],
            'ended',
            tx,
          );
          if (!updated) {
            throw new ConflictError('Published campaign status changed concurrently.');
          }

          await auditLog.append(
            {
              actorUserId: identity.userId,
              actorType: actorTypeForScope(scope),
              action: 'publishing.campaign_ended',
              outcome: 'success',
              targetType: 'published_campaign',
              targetId: updated.id,
              requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId,
                previousStatus: published.status,
                status: updated.status,
              },
            },
            tx,
          );

          return toPublishedCampaignResponse(updated);
        }),
      );
    },

    async publishCampaign(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      input: PublishCampaignRequest,
      requestId: string | null = null,
    ): Promise<ApiPublishedCampaignResponse> {
      return runWithRejectionAudit(auditLog, () =>
        unitOfWork.runWithAdvisoryLock(campaignPublishLockKey(campaignId), async (tx) => {
          const scope = await authorizationEngine.authorizeOrganisation(
            identity,
            organisationId,
            'organisation:publishing:write',
            tx,
          );
          if (scope.accessRole !== 'platform_staff') {
            throw rejectPublishingAction(
              scope,
              'publishing.publish.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'STAFF_ONLY' },
              new ForbiddenError('Only Alias staff may perform this action.'),
            );
          }

          const campaign = await findCampaignInOrganisation(scope, campaignId, tx);
          if (!campaign) throw new NotFoundError('Campaign not found');

          if (campaign.stage !== 'publishing' && campaign.stage !== 'creatives') {
            throw rejectPublishingAction(
              scope,
              'publishing.publish.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'INVALID_STAGE', currentStage: campaign.stage },
              new ConflictError('Campaign must be at the publishing stage before publishing.'),
            );
          }

          const meta = await publishingRepository.findMetaConnectionByOrganisation(
            scope.organisationId,
            tx,
          );
          if (meta?.status !== 'connected') {
            throw rejectPublishingAction(
              scope,
              'publishing.publish.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'META_NOT_CONNECTED' },
              new ConflictError('Meta ad account must be connected before publishing.'),
            );
          }

          const creativeStatus = await findCreativeSetStatus(
            scope,
            campaignId,
            input.creativeSetId,
            tx,
          );
          if (!creativeStatus) throw new NotFoundError('Creative set not found');
          if (creativeStatus !== 'approved') {
            throw rejectPublishingAction(
              scope,
              'publishing.publish.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'CREATIVES_NOT_APPROVED', creativeStatus },
              new ConflictError('Creative set must be approved by the client before publishing.'),
            );
          }

          const approvedPlan = await findApprovedBudgetPlan(scope, campaignId, tx);
          if (!approvedPlan) {
            throw rejectPublishingAction(
              scope,
              'publishing.publish.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'PLAN_NOT_APPROVED' },
              new ConflictError('Budget plan must be approved before publishing.'),
            );
          }

          const existing = await publishingRepository.findPublishedCampaignByCampaignId(
            scope.organisationId,
            campaignId,
            tx,
          );
          if (existing) {
            throw rejectPublishingAction(
              scope,
              'publishing.publish.rejected',
              'campaign',
              campaignId,
              requestId,
              { reason: 'ALREADY_PUBLISHED' },
              new ConflictError('This campaign has already been published.'),
            );
          }

          const created = await publishingRepository.createPublishedCampaign(
            {
              id: generateId(),
              organisationId: scope.organisationId,
              campaignId,
              creativeSetId: input.creativeSetId,
              name: input.name,
              status: 'live',
              budgetPoisha: approvedPlan.totalPoisha,
              publishedByUserId: identity.userId,
              publishedAt: new Date(),
            },
            tx,
          );

          const advancedCampaign = await updateCampaignStage(
            scope,
            campaignId,
            POST_APPROVAL_CAMPAIGN_STAGE.publishing,
            tx,
            ALLOWED_PUBLISH_FROM_STAGES,
          );
          if (!advancedCampaign) {
            throw new ConflictError('Campaign stage changed concurrently.');
          }

          await auditLog.append(
            {
              actorUserId: identity.userId,
              actorType: 'admin',
              action: 'publishing.campaign_published',
              outcome: 'success',
              targetType: 'published_campaign',
              targetId: created.id,
              requestId,
              metadata: {
                organisationId: scope.organisationId,
                campaignId,
                creativeSetId: input.creativeSetId,
                budgetPlanId: approvedPlan.id,
                budgetPoisha: approvedPlan.totalPoisha,
                previousStage: campaign.stage,
                nextStage: advancedCampaign.stage,
              },
            },
            tx,
          );

          return toPublishedCampaignResponse(created);
        }),
      );
    },

    async getPublishedCampaign(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
    ): Promise<ApiPublishedCampaignResponse | null> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const row = await publishingRepository.findPublishedCampaignByCampaignId(
        scope.organisationId,
        campaignId,
      );
      return row ? toPublishedCampaignResponse(row) : null;
    },

    async listPublishedPosts(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId?: string,
    ): Promise<ApiPublishedPostResponse[]> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const rows = await publishingRepository.listPublishedPostsByOrganisation(
        scope.organisationId,
        campaignId,
      );
      return rows.map(toPublishedPostResponse);
    },

    async createPublishedPost(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      input: CreatePublishedPostRequest,
    ): Promise<ApiPublishedPostResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:write',
      );
      requireStaff(scope);

      const content = input.content.trim();
      if (content.length < 1 || content.length > PUBLISHED_POST_CONTENT_MAX_LENGTH) {
        throw new ValidationError(
          `Post content must be between 1 and ${PUBLISHED_POST_CONTENT_MAX_LENGTH} characters.`,
        );
      }
      if (input.imageUrl !== undefined && !isAllowedPostImageUrl(input.imageUrl)) {
        throw new ValidationError('imageUrl must start with /demo/ or https://');
      }

      const campaign = await findCampaignInOrganisation(scope, campaignId);
      if (!campaign) throw new NotFoundError('Campaign not found');

      const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
      const now = new Date();
      const created = await publishingRepository.createPublishedPost({
        id: generateId(),
        organisationId: scope.organisationId,
        campaignId,
        platform: input.platform,
        content,
        imageUrl: input.imageUrl ?? null,
        status: scheduledAt ? 'scheduled' : 'published',
        scheduledAt,
        publishedAt: scheduledAt ? null : now,
        createdByUserId: identity.userId,
      });
      return toPublishedPostResponse(created);
    },

    async getPublishedPost(
      identity: AuthenticatedIdentity,
      organisationId: string,
      postId: string,
    ): Promise<ApiPublishedPostResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const row = await publishingRepository.findPublishedPostById(scope.organisationId, postId);
      if (!row) throw new NotFoundError('Published post not found');
      return toPublishedPostResponse(row);
    },

    async recordCampaignResults(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      input: RecordCampaignResultsRequest,
      requestId: string | null = null,
    ): Promise<ApiCampaignMetricsResponse> {
      return changeResults(
        identity,
        organisationId,
        campaignId,
        requestId,
        async ({ scope, stage }, tx) => {
          const period = {
            periodFrom: new Date(input.periodFrom),
            periodTo: new Date(input.periodTo),
          };
          await refuseOverlap(scope, campaignId, period, null, tx);

          const snapshot = await publishingRepository.createMetricsSnapshot(
            {
              id: generateId(),
              organisationId: scope.organisationId,
              campaignId,
              ...period,
              spendPoisha: input.spendPoisha,
              impressions: input.impressions,
              clicks: input.clicks,
              messages: input.messages,
            },
            tx,
          );

          let nextStage = stage;
          if (stage === 'live') {
            const advanced = await updateCampaignStage(
              scope,
              campaignId,
              POST_APPROVAL_CAMPAIGN_STAGE.live,
              tx,
              ['live'],
            );
            if (!advanced) {
              throw new ConflictError('Campaign stage changed concurrently.');
            }
            nextStage = advanced.stage;
          }

          await appendResultsAudit(
            scope,
            'publishing.results_recorded',
            snapshot,
            requestId,
            { after: resultsForAudit(snapshot), nextStage },
            tx,
          );
          return toMetricsResponse(snapshot);
        },
      );
    },

    /** Staff correct a recorded period. Works for live, paused and ended campaigns. */
    async updateCampaignResults(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      resultId: string,
      input: UpdateCampaignResultsRequest,
      requestId: string | null = null,
    ): Promise<ApiCampaignMetricsResponse> {
      return changeResults(
        identity,
        organisationId,
        campaignId,
        requestId,
        async ({ scope }, tx) => {
          const before = await requireResult(scope, campaignId, resultId, tx);
          if (before.updatedAt.toISOString() !== new Date(input.expectedUpdatedAt).toISOString()) {
            throw new ConflictError(
              'Someone else changed these results. Load them again before you edit.',
              'CONFLICT',
              [
                {
                  path: 'expectedUpdatedAt',
                  code: RESULTS_CHANGED_BY_OTHERS,
                  message: 'The results changed after they were loaded.',
                },
              ],
            );
          }
          const period = {
            periodFrom: new Date(input.periodFrom),
            periodTo: new Date(input.periodTo),
          };
          await refuseOverlap(scope, campaignId, period, resultId, tx);

          const after = await publishingRepository.updateMetricsSnapshot(
            {
              id: resultId,
              organisationId: scope.organisationId,
              campaignId,
              ...period,
              spendPoisha: input.spendPoisha,
              impressions: input.impressions,
              clicks: input.clicks,
              messages: input.messages,
            },
            tx,
          );
          if (!after) throw new NotFoundError('Results not found');

          await appendResultsAudit(
            scope,
            'publishing.results_updated',
            after,
            requestId,
            { before: resultsForAudit(before), after: resultsForAudit(after) },
            tx,
          );
          return toMetricsResponse(after);
        },
      );
    },

    /** Staff delete a period entered by mistake. The campaign stays published. */
    async deleteCampaignResults(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      resultId: string,
      requestId: string | null = null,
    ): Promise<{ deleted: true }> {
      return changeResults(
        identity,
        organisationId,
        campaignId,
        requestId,
        async ({ scope }, tx) => {
          const before = await requireResult(scope, campaignId, resultId, tx);
          await publishingRepository.deleteMetricsSnapshot(
            scope.organisationId,
            campaignId,
            resultId,
            tx,
          );
          await appendResultsAudit(
            scope,
            'publishing.results_deleted',
            before,
            requestId,
            { before: resultsForAudit(before) },
            tx,
          );
          return { deleted: true as const };
        },
      );
    },

    async listCampaignMetrics(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
    ): Promise<ApiCampaignMetricsResponse[]> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const rows = await publishingRepository.listMetricsByCampaign(
        scope.organisationId,
        campaignId,
      );
      return rows.map(toMetricsResponse);
    },

    async listCampaignInsights(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
    ) {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const rows = await publishingRepository.listMetricsByCampaign(
        scope.organisationId,
        campaignId,
      );
      const isStaff = scope.accessRole === 'platform_staff';
      return rows.map((row) => toInsightResponse(row, isStaff));
    },

    async getCampaignInsight(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      insightId: string,
    ) {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const rows = await publishingRepository.listMetricsByCampaign(
        scope.organisationId,
        campaignId,
      );
      const row = rows.find((item) => item.id === insightId);
      if (!row) throw new NotFoundError('Insight not found');
      return toInsightResponse(row, scope.accessRole === 'platform_staff');
    },

    async getAnalyticsOverview(
      identity: AuthenticatedIdentity,
      organisationId: string,
      platform?: MetaPlatform | 'all',
    ): Promise<ApiAnalyticsOverviewResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const filteredPlatform = platform && platform !== 'all' ? platform : undefined;
      const rows = await publishingRepository.listPostAnalyticsByOrganisation(
        scope.organisationId,
        filteredPlatform,
      );
      const totals = rows.reduce(
        (acc, item) => ({
          impressions: acc.impressions + item.impressions,
          reach: acc.reach + item.reach,
          likes: acc.likes + item.likes,
          comments: acc.comments + item.comments,
          shares: acc.shares + item.shares,
          clicks: acc.clicks + item.clicks,
        }),
        { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, clicks: 0 },
      );
      return {
        totalPosts: rows.length,
        ...totals,
        engagementRate: rows.length > 0 ? calculateEngagementRate(totals) : 0,
      };
    },

    async listPostAnalytics(
      identity: AuthenticatedIdentity,
      organisationId: string,
      platform?: MetaPlatform | 'all',
    ): Promise<ApiPostAnalyticsResponse[]> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const filteredPlatform = platform && platform !== 'all' ? platform : undefined;
      const rows = await publishingRepository.listPostAnalyticsByOrganisation(
        scope.organisationId,
        filteredPlatform,
      );
      return rows.map(toPostAnalyticsResponse);
    },

    async getPostAnalytics(
      identity: AuthenticatedIdentity,
      organisationId: string,
      postId: string,
    ): Promise<ApiPostAnalyticsResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:read',
      );
      const row = await publishingRepository.findPostAnalyticsByPostId(
        scope.organisationId,
        postId,
      );
      if (!row) throw new NotFoundError('Post analytics not found');
      return toPostAnalyticsResponse(row);
    },
  };
}

export type PublishingUseCases = ReturnType<typeof createPublishingUseCases>;
