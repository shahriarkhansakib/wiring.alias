import {
  type AnalyticsOverview,
  AnalyticsOverviewSchema,
  type MetaPlatform,
  type PostAnalytics,
} from '@alias/contracts';
import { canSeeOrganisation, requireSignedIn } from './access';
import { DemoError } from './errors';
import { readState } from './store';

export interface EngagementMetricsInput {
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
}

/**
 * M.I.R.A. engagement rate formula:
 * ((likes + comments + shares + clicks) / (reach > 0 ? reach : (impressions > 0 ? impressions : 1))) * 100
 * rounded to 2 decimal places.
 */
export function calculateEngagementRate(metrics: EngagementMetricsInput): number {
  const denominator =
    metrics.reach > 0 ? metrics.reach : metrics.impressions > 0 ? metrics.impressions : 1;
  const interactions = metrics.likes + metrics.comments + metrics.shares + metrics.clicks;
  return Math.round((interactions / denominator) * 100 * 100) / 100;
}

/** List all post analytics visible to the signed-in persona, optionally filtered by platform. */
export async function listPostAnalytics(
  platform: MetaPlatform | 'all' = 'all',
): Promise<PostAnalytics[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  return structuredClone(
    state.postAnalytics.filter(
      (entry) =>
        canSeeOrganisation(state, persona, entry.organisationId) &&
        (platform === 'all' || entry.platform === platform),
    ),
  );
}

/** Read analytics and timeline for a single post, or null if not found. */
export async function getPostAnalytics(postId: string): Promise<PostAnalytics | null> {
  const state = readState();
  const persona = requireSignedIn(state);
  const entry = state.postAnalytics.find((item) => item.postId === postId);
  if (!entry) return null;
  if (!canSeeOrganisation(state, persona, entry.organisationId)) {
    throw new DemoError('forbidden', 'You do not have access to this post analytics');
  }
  return structuredClone(entry);
}

/** Compute aggregated analytics overview across visible posts, optionally filtered by platform. */
export async function getAnalyticsOverview(
  platform: MetaPlatform | 'all' = 'all',
): Promise<AnalyticsOverview> {
  const items = await listPostAnalytics(platform);
  const totals = items.reduce(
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

  return AnalyticsOverviewSchema.parse({
    totalPosts: items.length,
    ...totals,
    engagementRate: items.length > 0 ? calculateEngagementRate(totals) : 0,
  });
}
