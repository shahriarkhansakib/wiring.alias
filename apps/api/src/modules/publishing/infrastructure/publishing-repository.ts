import { and, desc, eq } from 'drizzle-orm';
import { databaseErrorCode } from '../../../db/connection-error.js';
import { resolveExecutor } from '../../../db/executor.js';
import { ConflictError } from '../../../shared/errors.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type {
  CreateCampaignInsightInput,
  CreateMetricsSnapshotInput,
  CreatePublishedCampaignInput,
  CreatePublishedPostInput,
  PublishingRepositoryPort,
  UpsertMetaConnectionInput,
  UpsertPostAnalyticsInput,
} from '../domain/ports.js';
import type {
  CampaignInsightRecord,
  CampaignMetricsSnapshotRecord,
  MetaConnectionRecord,
  MetaConnectionStatus,
  MetaPlatform,
  PostAnalyticsRecord,
  PublishedCampaignRecord,
  PublishedCampaignStatus,
  PublishedPostRecord,
  PublishedPostStatus,
} from '../domain/types.js';
import {
  campaignInsights,
  campaignMetricsSnapshots,
  metaConnections,
  postAnalytics,
  publishedCampaigns,
  publishedPosts,
} from './schema.js';

type DbHandle = Parameters<typeof resolveExecutor>[0];

function mapMetaConnection(row: typeof metaConnections.$inferSelect): MetaConnectionRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    status: row.status as MetaConnectionStatus,
    adAccountName: row.adAccountName,
    adAccountId: row.adAccountId,
    pageName: row.pageName,
    connectedByUserId: row.connectedByUserId,
    connectedAt: row.connectedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapPublishedCampaign(
  row: typeof publishedCampaigns.$inferSelect,
): PublishedCampaignRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    creativeSetId: row.creativeSetId,
    name: row.name,
    status: row.status as PublishedCampaignStatus,
    budgetPoisha: row.budgetPoisha,
    publishedByUserId: row.publishedByUserId,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapPublishedPost(row: typeof publishedPosts.$inferSelect): PublishedPostRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    platform: row.platform as MetaPlatform,
    content: row.content,
    imageUrl: row.imageUrl,
    status: row.status as PublishedPostStatus,
    scheduledAt: row.scheduledAt,
    publishedAt: row.publishedAt,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapMetricsSnapshot(
  row: typeof campaignMetricsSnapshots.$inferSelect,
): CampaignMetricsSnapshotRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    periodFrom: row.periodFrom,
    periodTo: row.periodTo,
    spendPoisha: row.spendPoisha,
    impressions: row.impressions,
    clicks: row.clicks,
    messages: row.messages,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapInsight(row: typeof campaignInsights.$inferSelect): CampaignInsightRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    summary: row.summary,
    findings: row.findings,
    recommendations: row.recommendations,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rethrowConflict(error: unknown, message: string): never {
  if (databaseErrorCode(error) === '23505') {
    throw new ConflictError(message);
  }
  throw error;
}

export function createDrizzlePublishingRepository(db: DbHandle): PublishingRepositoryPort {
  return {
    async findMetaConnectionByOrganisation(
      organisationId: string,
      tx?: TransactionContext,
    ): Promise<MetaConnectionRecord | null> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(metaConnections)
        .where(eq(metaConnections.organisationId, organisationId))
        .limit(1);
      return row ? mapMetaConnection(row) : null;
    },

    async upsertMetaConnection(
      input: UpsertMetaConnectionInput,
      tx?: TransactionContext,
    ): Promise<MetaConnectionRecord> {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      const [row] = await executor
        .insert(metaConnections)
        .values({
          id: input.id,
          organisationId: input.organisationId,
          status: input.status,
          adAccountName: input.adAccountName,
          adAccountId: input.adAccountId,
          pageName: input.pageName,
          connectedByUserId: input.connectedByUserId,
          connectedAt: input.connectedAt,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: metaConnections.organisationId,
          set: {
            status: input.status,
            adAccountName: input.adAccountName,
            adAccountId: input.adAccountId,
            pageName: input.pageName,
            connectedByUserId: input.connectedByUserId,
            connectedAt: input.connectedAt,
            updatedAt: now,
          },
        })
        .returning();
      if (!row) throw new Error('Failed to upsert meta_connections row.');
      return mapMetaConnection(row);
    },

    async findPublishedCampaignByCampaignId(
      organisationId: string,
      campaignId: string,
      tx?: TransactionContext,
    ): Promise<PublishedCampaignRecord | null> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(publishedCampaigns)
        .where(
          and(
            eq(publishedCampaigns.organisationId, organisationId),
            eq(publishedCampaigns.campaignId, campaignId),
          ),
        )
        .limit(1);
      return row ? mapPublishedCampaign(row) : null;
    },

    async listPublishedCampaigns(tx?: TransactionContext): Promise<PublishedCampaignRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(publishedCampaigns)
        .orderBy(desc(publishedCampaigns.publishedAt));
      return rows.map(mapPublishedCampaign);
    },

    async createPublishedCampaign(
      input: CreatePublishedCampaignInput,
      tx?: TransactionContext,
    ): Promise<PublishedCampaignRecord> {
      const executor = resolveExecutor(db, tx);
      try {
        const [row] = await executor
          .insert(publishedCampaigns)
          .values({
            id: input.id,
            organisationId: input.organisationId,
            campaignId: input.campaignId,
            creativeSetId: input.creativeSetId,
            name: input.name,
            status: input.status,
            budgetPoisha: input.budgetPoisha,
            publishedByUserId: input.publishedByUserId,
            publishedAt: input.publishedAt,
          })
          .returning();
        if (!row) throw new Error('Failed to create published_campaigns row.');
        return mapPublishedCampaign(row);
      } catch (error) {
        rethrowConflict(error, 'This campaign has already been published.');
      }
    },

    async createPublishedPost(
      input: CreatePublishedPostInput,
      tx?: TransactionContext,
    ): Promise<PublishedPostRecord> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .insert(publishedPosts)
        .values({
          id: input.id,
          organisationId: input.organisationId,
          campaignId: input.campaignId,
          platform: input.platform,
          content: input.content,
          imageUrl: input.imageUrl,
          status: input.status,
          scheduledAt: input.scheduledAt,
          publishedAt: input.publishedAt,
          createdByUserId: input.createdByUserId,
        })
        .returning();
      if (!row) throw new Error('Failed to create published_posts row.');
      return mapPublishedPost(row);
    },

    async listPublishedPostsByOrganisation(
      organisationId: string,
      campaignId?: string,
      tx?: TransactionContext,
    ): Promise<PublishedPostRecord[]> {
      const executor = resolveExecutor(db, tx);
      const condition = campaignId
        ? and(
            eq(publishedPosts.organisationId, organisationId),
            eq(publishedPosts.campaignId, campaignId),
          )
        : eq(publishedPosts.organisationId, organisationId);
      const rows = await executor
        .select()
        .from(publishedPosts)
        .where(condition)
        .orderBy(desc(publishedPosts.createdAt));
      return rows.map(mapPublishedPost);
    },

    async findPublishedPostById(
      organisationId: string,
      postId: string,
      tx?: TransactionContext,
    ): Promise<PublishedPostRecord | null> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(publishedPosts)
        .where(
          and(eq(publishedPosts.organisationId, organisationId), eq(publishedPosts.id, postId)),
        )
        .limit(1);
      return row ? mapPublishedPost(row) : null;
    },

    async createMetricsSnapshot(
      input: CreateMetricsSnapshotInput,
      tx?: TransactionContext,
    ): Promise<CampaignMetricsSnapshotRecord> {
      const executor = resolveExecutor(db, tx);
      try {
        const [row] = await executor
          .insert(campaignMetricsSnapshots)
          .values({
            id: input.id,
            organisationId: input.organisationId,
            campaignId: input.campaignId,
            periodFrom: input.periodFrom,
            periodTo: input.periodTo,
            spendPoisha: input.spendPoisha,
            impressions: input.impressions,
            clicks: input.clicks,
            messages: input.messages,
          })
          .returning();
        if (!row) throw new Error('Failed to create campaign_metrics_snapshots row.');
        return mapMetricsSnapshot(row);
      } catch (error) {
        rethrowConflict(error, 'Metrics for this campaign and period already exist.');
      }
    },

    async listMetricsByCampaign(
      organisationId: string,
      campaignId: string,
      tx?: TransactionContext,
    ): Promise<CampaignMetricsSnapshotRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(campaignMetricsSnapshots)
        .where(
          and(
            eq(campaignMetricsSnapshots.organisationId, organisationId),
            eq(campaignMetricsSnapshots.campaignId, campaignId),
          ),
        )
        .orderBy(desc(campaignMetricsSnapshots.periodTo));
      return rows.map(mapMetricsSnapshot);
    },

    async upsertPostAnalytics(
      input: UpsertPostAnalyticsInput,
      tx?: TransactionContext,
    ): Promise<PostAnalyticsRecord | null> {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      await executor
        .insert(postAnalytics)
        .values({
          id: input.id,
          organisationId: input.organisationId,
          postId: input.postId,
          impressions: input.impressions,
          reach: input.reach,
          likes: input.likes,
          comments: input.comments,
          shares: input.shares,
          clicks: input.clicks,
          timeline: input.timeline,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: postAnalytics.postId,
          set: {
            impressions: input.impressions,
            reach: input.reach,
            likes: input.likes,
            comments: input.comments,
            shares: input.shares,
            clicks: input.clicks,
            timeline: input.timeline,
            updatedAt: now,
          },
        });
      return this.findPostAnalyticsByPostId(input.organisationId, input.postId, tx);
    },

    async listPostAnalyticsByOrganisation(
      organisationId: string,
      platform?: MetaPlatform,
      tx?: TransactionContext,
    ): Promise<PostAnalyticsRecord[]> {
      const executor = resolveExecutor(db, tx);
      const condition = platform
        ? and(
            eq(postAnalytics.organisationId, organisationId),
            eq(publishedPosts.platform, platform),
          )
        : eq(postAnalytics.organisationId, organisationId);
      const rows = await executor
        .select({
          analytics: postAnalytics,
          platform: publishedPosts.platform,
        })
        .from(postAnalytics)
        .innerJoin(publishedPosts, eq(postAnalytics.postId, publishedPosts.id))
        .where(condition)
        .orderBy(desc(postAnalytics.updatedAt));
      return rows.map(({ analytics, platform: postPlatform }) => ({
        ...analytics,
        platform: postPlatform as MetaPlatform,
      }));
    },

    async findPostAnalyticsByPostId(
      organisationId: string,
      postId: string,
      tx?: TransactionContext,
    ): Promise<PostAnalyticsRecord | null> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select({
          analytics: postAnalytics,
          platform: publishedPosts.platform,
        })
        .from(postAnalytics)
        .innerJoin(publishedPosts, eq(postAnalytics.postId, publishedPosts.id))
        .where(
          and(eq(postAnalytics.organisationId, organisationId), eq(postAnalytics.postId, postId)),
        )
        .limit(1);
      if (!row) return null;
      return {
        ...row.analytics,
        platform: row.platform as MetaPlatform,
      };
    },

    async createCampaignInsight(
      input: CreateCampaignInsightInput,
      tx?: TransactionContext,
    ): Promise<CampaignInsightRecord> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .insert(campaignInsights)
        .values({
          id: input.id,
          organisationId: input.organisationId,
          campaignId: input.campaignId,
          summary: input.summary,
          findings: input.findings,
          recommendations: input.recommendations,
        })
        .returning();
      if (!row) throw new Error('Failed to create campaign_insights row.');
      return mapInsight(row);
    },

    async listInsightsByCampaign(
      organisationId: string,
      campaignId: string,
      tx?: TransactionContext,
    ): Promise<CampaignInsightRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(campaignInsights)
        .where(
          and(
            eq(campaignInsights.organisationId, organisationId),
            eq(campaignInsights.campaignId, campaignId),
          ),
        )
        .orderBy(desc(campaignInsights.createdAt));
      return rows.map(mapInsight);
    },

    async findInsightById(
      organisationId: string,
      campaignId: string,
      insightId: string,
      tx?: TransactionContext,
    ): Promise<CampaignInsightRecord | null> {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(campaignInsights)
        .where(
          and(
            eq(campaignInsights.organisationId, organisationId),
            eq(campaignInsights.campaignId, campaignId),
            eq(campaignInsights.id, insightId),
          ),
        )
        .limit(1);
      return row ? mapInsight(row) : null;
    },
  };
}
