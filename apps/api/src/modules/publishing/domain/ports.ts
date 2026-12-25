import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type {
  CampaignMetricsSnapshotRecord,
  MetaConnectionRecord,
  MetaPlatform,
  PostAnalyticsRecord,
  PublishedCampaignRecord,
  PublishedCampaignStatus,
  PublishedPostRecord,
  PublishedPostStatus,
  PublishingQueueItemRecord,
  TimelinePoint,
} from './types.js';

export interface UpsertMetaConnectionInput {
  id: string;
  organisationId: string;
  status: 'not_connected' | 'connected';
  adAccountName: string | null;
  adAccountId: string | null;
  pageName: string | null;
  connectedByUserId: string | null;
  connectedAt: Date | null;
}

export interface CreatePublishedCampaignInput {
  id: string;
  organisationId: string;
  campaignId: string;
  creativeSetId: string;
  name: string;
  status: PublishedCampaignStatus;
  budgetPoisha: number;
  publishedByUserId: string;
  publishedAt: Date;
}

export interface CreatePublishedPostInput {
  id: string;
  organisationId: string;
  campaignId: string;
  platform: MetaPlatform;
  content: string;
  imageUrl: string | null;
  status: PublishedPostStatus;
  scheduledAt: Date | null;
  publishedAt: Date | null;
  createdByUserId: string;
}

export interface CreateMetricsSnapshotInput {
  id: string;
  organisationId: string;
  campaignId: string;
  periodFrom: Date;
  periodTo: Date;
  spendPoisha: number;
  impressions: number;
  clicks: number;
  messages: number;
}

export type UpdateMetricsSnapshotInput = CreateMetricsSnapshotInput;

export interface UpsertPostAnalyticsInput {
  id: string;
  organisationId: string;
  postId: string;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
  timeline: TimelinePoint[];
}

export interface PublishingRepositoryPort {
  findMetaConnectionByOrganisation(
    organisationId: string,
    tx?: TransactionContext,
  ): Promise<MetaConnectionRecord | null>;
  upsertMetaConnection(
    input: UpsertMetaConnectionInput,
    tx?: TransactionContext,
  ): Promise<MetaConnectionRecord>;

  findPublishedCampaignByCampaignId(
    organisationId: string,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<PublishedCampaignRecord | null>;
  listPublishedCampaigns(tx?: TransactionContext): Promise<PublishedCampaignRecord[]>;
  listPublishingQueue(
    organisationIds: readonly string[],
    query: { page: number; limit: number; readyToPublish?: boolean },
    tx?: TransactionContext,
  ): Promise<{ items: PublishingQueueItemRecord[]; total: number }>;
  createPublishedCampaign(
    input: CreatePublishedCampaignInput,
    tx?: TransactionContext,
  ): Promise<PublishedCampaignRecord>;
  updatePublishedCampaignStatus(
    organisationId: string,
    campaignId: string,
    expectedStatuses: readonly PublishedCampaignStatus[],
    nextStatus: PublishedCampaignStatus,
    tx?: TransactionContext,
  ): Promise<PublishedCampaignRecord | null>;

  createPublishedPost(
    input: CreatePublishedPostInput,
    tx?: TransactionContext,
  ): Promise<PublishedPostRecord>;
  listPublishedPostsByOrganisation(
    organisationId: string,
    campaignId?: string,
    tx?: TransactionContext,
  ): Promise<PublishedPostRecord[]>;
  findPublishedPostById(
    organisationId: string,
    postId: string,
    tx?: TransactionContext,
  ): Promise<PublishedPostRecord | null>;

  createMetricsSnapshot(
    input: CreateMetricsSnapshotInput,
    tx?: TransactionContext,
  ): Promise<CampaignMetricsSnapshotRecord>;
  listMetricsByCampaign(
    organisationId: string,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<CampaignMetricsSnapshotRecord[]>;
  /** Replaces the period and numbers. Returns `null` when the campaign has no such result. */
  updateMetricsSnapshot(
    input: UpdateMetricsSnapshotInput,
    tx?: TransactionContext,
  ): Promise<CampaignMetricsSnapshotRecord | null>;
  /** Returns `false` when the campaign has no such result. */
  deleteMetricsSnapshot(
    organisationId: string,
    campaignId: string,
    id: string,
    tx?: TransactionContext,
  ): Promise<boolean>;

  upsertPostAnalytics(
    input: UpsertPostAnalyticsInput,
    tx?: TransactionContext,
  ): Promise<PostAnalyticsRecord | null>;
  listPostAnalyticsByOrganisation(
    organisationId: string,
    platform?: MetaPlatform,
    tx?: TransactionContext,
  ): Promise<PostAnalyticsRecord[]>;
  findPostAnalyticsByPostId(
    organisationId: string,
    postId: string,
    tx?: TransactionContext,
  ): Promise<PostAnalyticsRecord | null>;
}
