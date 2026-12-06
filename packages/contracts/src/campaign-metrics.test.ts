import { describe, expect, it } from 'vitest';
import { CampaignMetricsSchema } from './campaign-metrics.js';

const metrics = {
  campaignId: 'campaign-1',
  from: '2026-11-03T00:00:00+06:00',
  to: '2026-11-16T23:59:59+06:00',
  spend: 2_845_000,
  impressions: 182_400,
  clicks: 3_720,
  messages: 214,
};

describe('CampaignMetricsSchema', () => {
  describe('happy paths', () => {
    it('accepts the story metrics', () => {
      expect(CampaignMetricsSchema.parse(metrics)).toEqual(metrics);
    });
  });

  describe('edge cases', () => {
    it('accepts all zeros over a period of one instant', () => {
      const empty = {
        ...metrics,
        to: metrics.from,
        spend: 0,
        impressions: 0,
        clicks: 0,
        messages: 0,
      };
      expect(CampaignMetricsSchema.safeParse(empty).success).toBe(true);
    });

    it('compares times across offsets by instant, not by text', () => {
      // 05:00+06:00 is 23:00Z the day before, so it is after 22:00Z.
      const acrossOffsets = {
        ...metrics,
        from: '2026-11-02T22:00:00Z',
        to: '2026-11-03T05:00:00+06:00',
      };
      expect(CampaignMetricsSchema.safeParse(acrossOffsets).success).toBe(true);
    });

    it('accepts clicks equal to impressions', () => {
      expect(CampaignMetricsSchema.safeParse({ ...metrics, clicks: 182_400 }).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['more clicks than impressions', { ...metrics, clicks: 182_401 }],
      ['a period that ends before it starts', { ...metrics, to: '2026-11-01T00:00:00+06:00' }],
      ['a negative count', { ...metrics, messages: -1 }],
      ['a fractional count', { ...metrics, impressions: 10.5 }],
      ['spend in taka as a decimal', { ...metrics, spend: 28_450.5 }],
    ])('rejects %s', (_label, value) => {
      expect(CampaignMetricsSchema.safeParse(value).success).toBe(false);
    });
  });
});
