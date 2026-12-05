import { describe, expect, it } from 'vitest';
import { CampaignSchema, CampaignStatusSchema } from './campaign.js';

const campaign = {
  id: 'campaign-1',
  runId: 'run-1',
  organisationId: 'org-kanchan-bake-house',
  name: 'Kanchan Bake House: custom cakes',
  status: 'live',
  publishedAt: '2026-11-03T10:00:00+06:00',
  budget: 3_000_000,
  creativeSetId: 'creative-set-1',
};

describe('CampaignSchema', () => {
  describe('happy paths', () => {
    it('accepts a live campaign', () => {
      expect(CampaignSchema.parse(campaign)).toEqual(campaign);
    });
  });

  describe('edge cases', () => {
    it('lists the three statuses', () => {
      expect(CampaignStatusSchema.options).toEqual(['live', 'paused', 'ended']);
    });

    it.each(['paused', 'ended'])('accepts a %s campaign', (status) => {
      expect(CampaignSchema.safeParse({ ...campaign, status }).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an unknown status', { ...campaign, status: 'draft' }],
      ['a fractional budget', { ...campaign, budget: 0.5 }],
      ['no creative set', { ...campaign, creativeSetId: '' }],
      ['a publish time without an offset', { ...campaign, publishedAt: '2026-11-03' }],
    ])('rejects %s', (_label, value) => {
      expect(CampaignSchema.safeParse(value).success).toBe(false);
    });
  });
});
