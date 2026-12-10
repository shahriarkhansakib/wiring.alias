import { describe, expect, it } from 'vitest';
import { PublishedPostSchema } from './published-post.js';

const validPost = {
  id: 'post-1',
  campaignId: 'camp-1',
  organisationId: 'org-1',
  platform: 'facebook',
  content: 'Eid collection is now live at Dhaka Threads!',
  imageUrl: '/images/eid-banner.png',
  status: 'published',
  publishedAt: '2026-04-01T10:00:00.000Z',
} as const;

describe('PublishedPostSchema', () => {
  describe('happy paths', () => {
    it('parses a valid published Meta post', () => {
      const parsed = PublishedPostSchema.parse(validPost);
      expect(parsed).toEqual(validPost);
    });

    it('parses a scheduled Instagram post without publishedAt or imageUrl', () => {
      const scheduled = {
        id: 'post-2',
        campaignId: 'camp-1',
        organisationId: 'org-1',
        platform: 'instagram',
        content: 'Dropping tomorrow at 6 PM.',
        status: 'scheduled',
        scheduledAt: '2026-04-02T12:00:00.000Z',
      };
      expect(PublishedPostSchema.parse(scheduled)).toEqual(scheduled);
    });
  });

  describe('edge cases', () => {
    it('accepts long Unicode text content', () => {
      const longUnicode = {
        ...validPost,
        content: 'নতুন কালেকশন এসে গেছে! '.repeat(40).trim(),
      };
      expect(PublishedPostSchema.parse(longUnicode).content).toBe(longUnicode.content);
    });
  });

  describe('error cases', () => {
    it('rejects unsupported platforms outside Meta MVP', () => {
      expect(() =>
        PublishedPostSchema.parse({ ...validPost, platform: 'tiktok' }),
      ).toThrow();
    });

    it('rejects blank content or invalid status', () => {
      expect(() =>
        PublishedPostSchema.parse({ ...validPost, content: '   ' }),
      ).toThrow();
      expect(() =>
        PublishedPostSchema.parse({ ...validPost, status: 'draft' }),
      ).toThrow();
    });
  });
});
