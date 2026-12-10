import { beforeEach, describe, expect, it } from 'vitest';
import { getPublishedPost, getPublishedPosts, publishPost } from './publishing';
import { NUSRAT, startAt } from './test-support';

describe('publishing data-access', () => {
  beforeEach(async () => {
    await startAt('start', NUSRAT);
  });

  describe('happy paths', () => {
    it('publishes a Meta post and reads it back by id and in the list', async () => {
      const created = await publishPost({
        campaignId: 'campaign-shapla-1',
        platform: 'facebook',
        content: 'New festive arrivals are live now!',
        imageUrl: '/images/festive.png',
      });

      expect(created.status).toBe('published');
      expect(created.publishedAt).toBeDefined();

      const fetched = await getPublishedPost(created.id);
      expect(fetched).toEqual(created);

      const list = await getPublishedPosts('campaign-shapla-1');
      expect(list.some((p) => p.id === created.id)).toBe(true);
    });

    it('schedules a post when scheduledAt is provided', async () => {
      const scheduled = await publishPost({
        campaignId: 'campaign-shapla-1',
        platform: 'instagram',
        content: 'Scheduled drop for tomorrow.',
        scheduledAt: '2026-05-01T10:00:00.000Z',
      });

      expect(scheduled.status).toBe('scheduled');
      expect(scheduled.scheduledAt).toBe('2026-05-01T10:00:00.000Z');
      expect(scheduled.publishedAt).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('returns an empty list for a campaign with no posts', async () => {
      const list = await getPublishedPosts('camp-nonexistent');
      expect(list).toEqual([]);
    });

    it('handles long Unicode content and repeated publishes', async () => {
      const unicodeContent = 'নতুন ঈদ কালেকশন! '.repeat(20).trim();
      const first = await publishPost({
        campaignId: 'campaign-shapla-1',
        platform: 'facebook',
        content: unicodeContent,
      });
      const second = await publishPost({
        campaignId: 'campaign-shapla-1',
        platform: 'facebook',
        content: unicodeContent,
      });

      expect(first.id).not.toBe(second.id);
      expect(first.content).toBe(unicodeContent);
    });
  });

  describe('error cases', () => {
    it('returns null for an unknown post id', async () => {
      expect(await getPublishedPost('post-does-not-exist')).toBeNull();
    });

    it('throws not_found for an unknown campaignId', async () => {
      await expect(
        publishPost({
          campaignId: 'camp-missing',
          platform: 'facebook',
          content: 'Hello',
        }),
      ).rejects.toMatchObject({ code: 'not_found' });
    });

    it('throws when content is blank', async () => {
      await expect(
        publishPost({
          campaignId: 'campaign-shapla-1',
          platform: 'facebook',
          content: '   ',
        }),
      ).rejects.toThrow();
    });
  });
});
