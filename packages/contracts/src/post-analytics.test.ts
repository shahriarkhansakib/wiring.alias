import { describe, expect, it } from 'vitest';
import { PostAnalyticsSchema } from './post-analytics.js';

const validAnalytics = {
  postId: 'post-shapla-1',
  organisationId: 'org-shapla',
  platform: 'facebook',
  impressions: 1500,
  reach: 1200,
  likes: 80,
  comments: 12,
  shares: 9,
  clicks: 23,
  engagementRate: 10.33,
  timeline: [
    {
      date: '2026-09-24',
      impressions: 1500,
      reach: 1200,
      likes: 80,
      comments: 12,
      shares: 9,
      clicks: 23,
      engagementRate: 10.33,
    },
  ],
} as const;

describe('PostAnalyticsSchema', () => {
  describe('happy paths', () => {
    it('parses valid post analytics with timeline', () => {
      expect(PostAnalyticsSchema.parse(validAnalytics)).toEqual(validAnalytics);
    });
  });

  describe('edge cases', () => {
    it('accepts an empty timeline array', () => {
      const emptyTimeline = { ...validAnalytics, timeline: [] };
      expect(PostAnalyticsSchema.parse(emptyTimeline).timeline).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('rejects negative counts or unsupported platform', () => {
      expect(() => PostAnalyticsSchema.parse({ ...validAnalytics, impressions: -1 })).toThrow();
      expect(() => PostAnalyticsSchema.parse({ ...validAnalytics, platform: 'tiktok' })).toThrow();
    });
  });
});
