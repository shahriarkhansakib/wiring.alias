import { describe, expect, it } from 'vitest';
import { InsightSchema, InsightSummarySchema } from './insight.js';

const insight = {
  id: 'insight-1',
  campaignId: 'campaign-1',
  summary: 'Stories brought messages at the lowest cost.',
  findings: ['Most orders came between 7 and 10 pm'],
  recommendations: ['Stories ৳12,000, Facebook Feed ৳11,000, Instagram Feed ৳7,000'],
  createdAt: '2026-11-17T10:00:00+06:00',
};

describe('InsightSchema', () => {
  describe('happy paths', () => {
    it('accepts an insight with findings and recommendations', () => {
      expect(InsightSchema.parse(insight)).toEqual(insight);
    });

    it('the summary schema keeps only what a client may see (D14)', () => {
      expect(InsightSummarySchema.parse(insight)).toEqual({
        id: 'insight-1',
        campaignId: 'campaign-1',
        summary: insight.summary,
        createdAt: insight.createdAt,
      });
    });
  });

  describe('edge cases', () => {
    it('accepts an insight with no findings or recommendations yet', () => {
      const bare = { ...insight, findings: [], recommendations: [] };
      expect(InsightSchema.safeParse(bare).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['a blank summary', { ...insight, summary: ' ' }],
      ['a blank recommendation', { ...insight, recommendations: [''] }],
      ['no campaign', { ...insight, campaignId: undefined }],
    ])('rejects %s', (_label, value) => {
      expect(InsightSchema.safeParse(value).success).toBe(false);
    });
  });
});
