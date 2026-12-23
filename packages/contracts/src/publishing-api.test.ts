import { describe, expect, it } from 'vitest';
import {
  CreatePublishedPostRequestSchema,
  PublishCampaignRequestSchema,
  PublishingImageUrlSchema,
  PublishingQueueItemSchema,
  PublishingQueueQuerySchema,
  PublishingQueueResponseSchema,
  RecordCampaignResultsRequestSchema,
} from './publishing-api.js';

describe('publishing API contracts', () => {
  describe('happy paths', () => {
    it('accepts /demo/ and https:// image URLs and valid post payload', () => {
      expect(PublishingImageUrlSchema.parse('/demo/post-1.png')).toBe('/demo/post-1.png');
      expect(PublishingImageUrlSchema.parse('https://cdn.example.com/ad.png')).toBe(
        'https://cdn.example.com/ad.png',
      );
      expect(
        CreatePublishedPostRequestSchema.parse({
          platform: 'facebook',
          content: 'Eid sale starts now!',
          imageUrl: '/demo/eid.png',
        }).platform,
      ).toBe('facebook');
      expect(
        PublishCampaignRequestSchema.parse({
          creativeSetId: '01900000-0000-7000-8000-000000000003',
          name: 'Eid Launch',
        }),
      ).toEqual({
        creativeSetId: '01900000-0000-7000-8000-000000000003',
        name: 'Eid Launch',
      });
      expect(PublishingQueueQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
      const queueItem = PublishingQueueItemSchema.parse({
        organisation: { id: '01900000-0000-7000-8000-000000000001', name: 'Shapla' },
        campaign: {
          id: '01900000-0000-7000-8000-000000000002',
          number: 1,
          name: 'Eid Launch',
          stage: 'publishing',
          startedAt: '2026-04-01T10:00:00.000Z',
        },
        meta: {
          status: 'connected',
          adAccountName: 'Shapla Ads',
          adAccountId: 'act_1',
          pageName: 'Shapla Page',
        },
        creativeSet: {
          id: '01900000-0000-7000-8000-000000000003',
          version: 1,
          status: 'approved',
        },
        approvedPlan: {
          id: '01900000-0000-7000-8000-000000000004',
          version: 1,
          totalPoisha: 3000000,
        },
        publishedCampaign: null,
        queueStatus: 'ready_to_publish',
        missing: [],
      });
      expect(
        PublishingQueueResponseSchema.parse({
          items: [queueItem],
          pagination: {
            page: 1,
            limit: 20,
            total: 1,
            totalPages: 1,
          },
        }).pagination.total,
      ).toBe(1);
    });
  });

  describe('edge cases', () => {
    it('accepts Unicode content up to 2200 chars', () => {
      const text = 'নতুন অফার! '.repeat(20).trim();
      expect(
        CreatePublishedPostRequestSchema.parse({ platform: 'instagram', content: text }).content,
      ).toBe(text);
    });
  });

  describe('error cases', () => {
    it('rejects non-https/non-demo image URLs and oversized content', () => {
      expect(() => PublishingImageUrlSchema.parse('http://example.com/a.png')).toThrow();
      expect(() => PublishingImageUrlSchema.parse('javascript:alert(1)')).toThrow();
      expect(() =>
        CreatePublishedPostRequestSchema.parse({
          platform: 'facebook',
          content: 'a'.repeat(2201),
        }),
      ).toThrow();
    });

    it('rejects clicks > impressions or reversed periods', () => {
      expect(() =>
        RecordCampaignResultsRequestSchema.parse({
          periodFrom: '2026-04-10T00:00:00.000Z',
          periodTo: '2026-04-01T00:00:00.000Z',
          spendPoisha: 1000,
          impressions: 100,
          clicks: 10,
          messages: 2,
        }),
      ).toThrow();
      expect(() =>
        RecordCampaignResultsRequestSchema.parse({
          periodFrom: '2026-04-01T00:00:00.000Z',
          periodTo: '2026-04-10T00:00:00.000Z',
          spendPoisha: 1000,
          impressions: 50,
          clicks: 60,
          messages: 2,
        }),
      ).toThrow();
      expect(() => PublishingQueueQuerySchema.parse({ page: 0 })).toThrow();
      expect(() => PublishingQueueQuerySchema.parse({ limit: 101 })).toThrow();
    });
  });
});
