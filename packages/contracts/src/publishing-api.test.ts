import { describe, expect, it } from 'vitest';
import {
  CreatePublishedPostRequestSchema,
  PublishCampaignRequestSchema,
  PublishingImageUrlSchema,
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
    });
  });
});
