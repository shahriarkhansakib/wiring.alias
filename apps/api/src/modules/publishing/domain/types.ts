export type MetaConnectionStatus = 'not_connected' | 'connected';
export type PublishedCampaignStatus = 'live' | 'paused' | 'ended';
export type MetaPlatform = 'facebook' | 'instagram';
export type PublishedPostStatus = 'scheduled' | 'published' | 'failed';
export type PublishingQueueStatus =
  | 'waiting_for_meta'
  | 'ready_to_publish'
  | 'live'
  | 'paused'
  | 'ended'
  | 'blocked';
export type PublishingQueueMissingReason =
  | 'meta_not_connected'
  | 'creative_set_not_approved'
  | 'budget_plan_not_approved';

export interface PublishingQueueItemRecord {
  organisation: {
    id: string;
    name: string;
  };
  campaign: {
    id: string;
    number: number;
    name: string;
    stage: string;
    startedAt: Date;
  };
  meta: {
    status: MetaConnectionStatus;
    adAccountName: string | null;
    adAccountId: string | null;
    pageName: string | null;
  };
  creativeSet: {
    id: string;
    version: number;
    status: 'staff_review' | 'client_review' | 'changes_requested' | 'approved';
  } | null;
  approvedPlan: {
    id: string;
    version: number;
    totalPoisha: number;
  } | null;
  publishedCampaign: PublishedCampaignRecord | null;
  queueStatus: PublishingQueueStatus;
  missing: PublishingQueueMissingReason[];
}

export const PUBLISHED_POST_CONTENT_MAX_LENGTH = 2200;

/** Matches #141 image validation: only https:// URLs or /demo/... paths. */
export function isAllowedPostImageUrl(url: string): boolean {
  return url.startsWith('/demo/') || url.startsWith('https://');
}

export interface TimelinePoint {
  date: string;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
}

export interface MetaConnectionRecord {
  id: string;
  organisationId: string;
  status: MetaConnectionStatus;
  adAccountName: string | null;
  adAccountId: string | null;
  pageName: string | null;
  connectedByUserId: string | null;
  connectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublishedCampaignRecord {
  id: string;
  organisationId: string;
  campaignId: string;
  creativeSetId: string;
  name: string;
  status: PublishedCampaignStatus;
  budgetPoisha: number;
  publishedByUserId: string;
  publishedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublishedPostRecord {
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
  createdAt: Date;
  updatedAt: Date;
}

export interface CampaignMetricsSnapshotRecord {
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
  updatedAt: Date;
}

export interface PostAnalyticsRecord {
  id: string;
  organisationId: string;
  postId: string;
  platform: MetaPlatform;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
  timeline: TimelinePoint[];
  createdAt: Date;
  updatedAt: Date;
}

/** CTR in percent, rounded to 2 decimal places. */
export function calculateCtr(metrics: { impressions: number; clicks: number }): number {
  return metrics.impressions > 0
    ? Math.round((metrics.clicks / metrics.impressions) * 100 * 100) / 100
    : 0;
}

/**
 * The summary the client reads for one period. It is built from the saved numbers every time, so
 * it always matches them after a correction.
 */
export function buildResultsSummary(metrics: {
  impressions: number;
  clicks: number;
  messages: number;
}): string {
  return `Campaign reached ${metrics.impressions} impressions with ${metrics.clicks} clicks (${calculateCtr(metrics)}% CTR) and ${metrics.messages} message conversations.`;
}

/**
 * True when two periods share a day. Both ends of a period are included, so 1–14 and 15–28 don't
 * overlap, and 1–14 and 14–28 do.
 */
export function periodsOverlap(
  a: { periodFrom: Date; periodTo: Date },
  b: { periodFrom: Date; periodTo: Date },
): boolean {
  const day = (date: Date) => date.toISOString().slice(0, 10);
  return day(a.periodFrom) <= day(b.periodTo) && day(b.periodFrom) <= day(a.periodTo);
}

/** M.I.R.A. engagement rate formula, rounded to 2 decimal places. */
export function calculateEngagementRate(metrics: {
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
}): number {
  const denominator =
    metrics.reach > 0 ? metrics.reach : metrics.impressions > 0 ? metrics.impressions : 1;
  const interactions = metrics.likes + metrics.comments + metrics.shares + metrics.clicks;
  return Math.round((interactions / denominator) * 100 * 100) / 100;
}
