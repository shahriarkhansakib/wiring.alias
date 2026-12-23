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
  RecordCampaignResultsRequest,
} from '@alias/contracts';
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
import type { PublishingRepositoryPort } from '../domain/ports.js';
import {
  type CampaignInsightRecord,
  calculateEngagementRate,
  isAllowedPostImageUrl,
  type MetaConnectionRecord,
  type MetaPlatform,
  type PostAnalyticsRecord,
  PUBLISHED_POST_CONTENT_MAX_LENGTH,
  type PublishedCampaignRecord,
  type PublishedPostRecord,
} from '../domain/types.js';

export interface PublishingUseCasesDeps {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  publishingRepository: PublishingRepositoryPort;
  findCampaignInOrganisation: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<{ id: string } | null>;
  findCreativeSetStatus: (
    scope: OrganisationScope,
    campaignId: string,
    creativeSetId: string,
    tx?: TransactionContext,
  ) => Promise<string | null>;
}

function toMetaConnectionResponse(
  organisationId: string,
  row: MetaConnectionRecord | null,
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

function toInsightResponse(row: CampaignInsightRecord, isStaff: boolean) {
  const summary = {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    summary: row.summary,
    createdAt: row.createdAt.toISOString(),
  };
  if (!isStaff) {
    return summary;
  }
  return {
    ...summary,
    findings: row.findings,
    recommendations: row.recommendations,
  };
}

function toMetricsResponse(row: {
  id: string;
  organisationId: string;
  campaignId: string;
  periodFrom: Date;
  periodTo: Date;
  spendPoisha: number;
  impressions: number;
  clicks: number;
  messages: number;
  createdAt: Date;
}): ApiCampaignMetricsResponse {
  const ctr =
    row.impressions > 0 ? Math.round((row.clicks / row.impressions) * 100 * 100) / 100 : 0;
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
    ctr,
    cpcPoisha,
    createdAt: row.createdAt.toISOString(),
  };
}

function requireStaff(scope: OrganisationScope): void {
  if (scope.accessRole !== 'platform_staff') {
    throw new ForbiddenError('Only Alias staff may perform this action.');
  }
}

function requireOwnerOrStaff(scope: OrganisationScope): void {
  if (scope.accessRole !== 'platform_staff' && scope.accessRole !== 'owner') {
    throw new ForbiddenError(
      'Only organisation owners or Alias staff may manage Meta connections.',
    );
  }
}

export function createPublishingUseCases(deps: PublishingUseCasesDeps) {
  const {
    unitOfWork,
    authorizationEngine,
    publishingRepository,
    findCampaignInOrganisation,
    findCreativeSetStatus,
  } = deps;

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
      return toMetaConnectionResponse(scope.organisationId, row);
    },

    async connectMeta(
      identity: AuthenticatedIdentity,
      organisationId: string,
      input: ConnectMetaRequest,
    ): Promise<ApiMetaConnectionResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:write',
      );
      requireOwnerOrStaff(scope);

      const saved = await publishingRepository.upsertMetaConnection({
        id: generateId(),
        organisationId: scope.organisationId,
        status: 'connected',
        adAccountName: input.adAccountName,
        adAccountId: input.adAccountId,
        pageName: input.pageName,
        connectedByUserId: identity.userId,
        connectedAt: new Date(),
      });
      return toMetaConnectionResponse(scope.organisationId, saved);
    },

    async disconnectMeta(
      identity: AuthenticatedIdentity,
      organisationId: string,
    ): Promise<ApiMetaConnectionResponse> {
      const scope = await authorizationEngine.authorizeOrganisation(
        identity,
        organisationId,
        'organisation:publishing:write',
      );
      requireOwnerOrStaff(scope);

      const saved = await publishingRepository.upsertMetaConnection({
        id: generateId(),
        organisationId: scope.organisationId,
        status: 'not_connected',
        adAccountName: null,
        adAccountId: null,
        pageName: null,
        connectedByUserId: null,
        connectedAt: null,
      });
      return toMetaConnectionResponse(scope.organisationId, saved);
    },

    async listPublishingQueue(
      identity: AuthenticatedIdentity,
    ): Promise<ApiPublishedCampaignResponse[]> {
      await authorizationEngine.requirePlatformAccess(identity, 'platform:status:read');
      const rows = await publishingRepository.listPublishedCampaigns();
      return rows.map(toPublishedCampaignResponse);
    },

    async publishCampaign(
      identity: AuthenticatedIdentity,
      organisationId: string,
      campaignId: string,
      input: PublishCampaignRequest,
    ): Promise<ApiPublishedCampaignResponse> {
      return unitOfWork.runInTransaction(async (tx) => {
        const scope = await authorizationEngine.authorizeOrganisation(
          identity,
          organisationId,
          'organisation:publishing:write',
          tx,
        );
        requireStaff(scope);

        const campaign = await findCampaignInOrganisation(scope, campaignId, tx);
        if (!campaign) throw new NotFoundError('Campaign not found');

        const meta = await publishingRepository.findMetaConnectionByOrganisation(
          scope.organisationId,
          tx,
        );
        if (!meta || meta.status !== 'connected') {
          throw new ConflictError('Meta ad account must be connected before publishing.');
        }

        const creativeStatus = await findCreativeSetStatus(
          scope,
          campaignId,
          input.creativeSetId,
          tx,
        );
        if (!creativeStatus) throw new NotFoundError('Creative set not found');
        if (creativeStatus !== 'approved') {
          throw new ConflictError('Creative set must be approved by the client before publishing.');
        }

        const existing = await publishingRepository.findPublishedCampaignByCampaignId(
          scope.organisationId,
          campaignId,
          tx,
        );
        if (existing) {
          throw new ConflictError('This campaign has already been published.');
        }

        const created = await publishingRepository.createPublishedCampaign(
          {
            id: generateId(),
            organisationId: scope.organisationId,
            campaignId,
            creativeSetId: input.creativeSetId,
            name: input.name,
            status: 'live',
            budgetPoisha: input.budgetPoisha,
            publishedByUserId: identity.userId,
            publishedAt: new Date(),
          },
          tx,
        );
        return toPublishedCampaignResponse(created);
      });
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
    ): Promise<ApiCampaignMetricsResponse> {
      return unitOfWork.runInTransaction(async (tx) => {
        const scope = await authorizationEngine.authorizeOrganisation(
          identity,
          organisationId,
          'organisation:publishing:write',
          tx,
        );
        requireStaff(scope);

        const campaign = await findCampaignInOrganisation(scope, campaignId, tx);
        if (!campaign) throw new NotFoundError('Campaign not found');

        const snapshot = await publishingRepository.createMetricsSnapshot(
          {
            id: generateId(),
            organisationId: scope.organisationId,
            campaignId,
            periodFrom: new Date(input.periodFrom),
            periodTo: new Date(input.periodTo),
            spendPoisha: input.spendPoisha,
            impressions: input.impressions,
            clicks: input.clicks,
            messages: input.messages,
          },
          tx,
        );

        const ctr =
          input.impressions > 0
            ? Math.round((input.clicks / input.impressions) * 100 * 100) / 100
            : 0;
        await publishingRepository.createCampaignInsight(
          {
            id: generateId(),
            organisationId: scope.organisationId,
            campaignId,
            summary: `Campaign reached ${input.impressions} impressions with ${input.clicks} clicks (${ctr}% CTR) and ${input.messages} message conversations.`,
            findings: [
              `Recorded ${input.messages} conversations from ${input.impressions} impressions.`,
            ],
            recommendations: ['Test a fresh headline variant in the next campaign run.'],
          },
          tx,
        );

        return toMetricsResponse(snapshot);
      });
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
      const rows = await publishingRepository.listInsightsByCampaign(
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
      const row = await publishingRepository.findInsightById(
        scope.organisationId,
        campaignId,
        insightId,
      );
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
