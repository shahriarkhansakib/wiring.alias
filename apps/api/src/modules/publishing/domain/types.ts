export type MetaConnectionStatus = 'not_connected' | 'connected';
export type PublishedCampaignStatus = 'live' | 'paused' | 'ended';
export type MetaPlatform = 'facebook' | 'instagram';
export type PublishedPostStatus = 'scheduled' | 'published' | 'failed';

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

export interface CampaignInsightRecord {
  id: string;
  organisationId: string;
  campaignId: string;
  summary: string;
  findings: string[];
  recommendations: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** Client-visible insight summary (D14): omits staff-only findings and recommendations. */
export interface CampaignInsightSummary {
  id: string;
  organisationId: string;
  campaignId: string;
  summary: string;
  createdAt: Date;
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
