import type { BdtAmount, CampaignMetrics } from '@alias/contracts';

/**
 * The rates a campaign screen shows next to Meta's counts. They are worked out for display and
 * never stored (the `CampaignMetrics` contract), so they can't disagree with the counts.
 */

/** Click-through rate as a fraction (`0.0204` for 2.04 %), or `null` with no impressions yet. */
export function clickThroughRate(metrics: Pick<CampaignMetrics, 'clicks' | 'impressions'>) {
  if (metrics.impressions === 0) return null;
  return metrics.clicks / metrics.impressions;
}

/**
 * Cost per click in whole poisha (rounded, because `Money` takes whole poisha), or `null` with no
 * clicks yet.
 */
export function costPerClick(metrics: Pick<CampaignMetrics, 'spend' | 'clicks'>): BdtAmount | null {
  if (metrics.clicks === 0) return null;
  return Math.round(metrics.spend / metrics.clicks);
}
