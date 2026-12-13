import { beforeEach, describe, expect, it } from 'vitest';
import {
  calculateEngagementRate,
  getAnalyticsOverview,
  getPostAnalytics,
  listPostAnalytics,
} from './analytics';
import { startAt } from './test-support';

describe('analytics data-access', () => {
  beforeEach(async () => {
    await startAt('start', 'farzana@kanchanbakehouse.example');
  });

  describe('happy paths', () => {
    it('computes aggregated overview and 2-decimal engagement rate', async () => {
      const overview = await getAnalyticsOverview('all');
      expect(overview.totalPosts).toBeGreaterThan(0);
      expect(overview.impressions).toBeGreaterThan(0);
      expect(overview.engagementRate).toBe(
        calculateEngagementRate({
          impressions: overview.impressions,
          reach: overview.reach,
          likes: overview.likes,
          comments: overview.comments,
          shares: overview.shares,
          clicks: overview.clicks,
        }),
      );
    });

    it('reads post analytics with timeline by postId', async () => {
      const post = await getPostAnalytics('post-shapla-1');
      expect(post).not.toBeNull();
      expect(post?.timeline.length).toBeGreaterThan(0);
    });
  });

  describe('edge cases', () => {
    it('falls back to impressions or 1 when reach is zero', () => {
      expect(
        calculateEngagementRate({
          impressions: 1000,
          reach: 0,
          likes: 50,
          comments: 10,
          shares: 5,
          clicks: 10,
        }),
      ).toBe(7.5);

      expect(
        calculateEngagementRate({
          impressions: 0,
          reach: 0,
          likes: 0,
          comments: 0,
          shares: 0,
          clicks: 0,
        }),
      ).toBe(0);
    });

    it('returns zeroed overview when platform filter has no posts', async () => {
      const igList = await listPostAnalytics('instagram');
      expect(igList).toEqual([]);
      const igOverview = await getAnalyticsOverview('instagram');
      expect(igOverview.totalPosts).toBe(0);
      expect(igOverview.engagementRate).toBe(0);
    });
  });

  describe('error cases', () => {
    it('returns null for an unknown postId', async () => {
      expect(await getPostAnalytics('post-unknown')).toBeNull();
    });
  });
});
