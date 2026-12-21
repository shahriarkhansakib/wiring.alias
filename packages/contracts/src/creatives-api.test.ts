import { describe, expect, it } from 'vitest';
import {
  CreateBoardAssetRequestSchema,
  isSafeImageSrc,
  RequestCreativeSetChangesRequestSchema,
  SafeImageSrcSchema,
  SaveBoardFolderContentsRequestSchema,
  UpdateCreativeItemRequestSchema,
} from './creatives-api.js';

describe('creatives-api contracts', () => {
  describe('happy paths', () => {
    it('accepts app-served /demo/ paths and https:// URLs for imageSrc', () => {
      expect(isSafeImageSrc('/demo/kanchan-custom-cake-feed.svg')).toBe(true);
      expect(isSafeImageSrc('/demo/board/cake-product.jpg')).toBe(true);
      expect(isSafeImageSrc('https://cdn.example.com/ads/cake-1.png')).toBe(true);
      expect(SafeImageSrcSchema.parse('https://images.example.org/p.jpg?w=800')).toBe(
        'https://images.example.org/p.jpg?w=800',
      );
      expect(
        CreateBoardAssetRequestSchema.parse({
          kind: 'product',
          label: 'Custom Cake',
          imageSrc: '/demo/board/cake-product.jpg',
          tag: 'taken_from_brief',
        }),
      ).toMatchObject({ kind: 'product', label: 'Custom Cake' });
    });

    it('accepts valid creative updates, change requests, and folder contents', () => {
      expect(
        UpdateCreativeItemRequestSchema.parse({
          primaryText: 'Freshly baked custom cakes delivered across Dhanmondi.',
          headline: 'Order now',
          callToAction: 'send_message',
          textAlign: 'center',
          scrim: true,
        }),
      ).toMatchObject({ textAlign: 'center', scrim: true });

      expect(
        RequestCreativeSetChangesRequestSchema.parse({ comment: 'Make the headline shorter' }),
      ).toEqual({ comment: 'Make the headline shorter' });

      expect(
        SaveBoardFolderContentsRequestSchema.parse({
          products: [
            { label: 'Cake', imageSrc: '/demo/board/cake-product.jpg', tag: 'added_by_us' },
          ],
          backgrounds: [],
          textFiles: [{ name: 'notes.txt', content: 'Bangla: ঈদ ক্যাম্পেইন' }],
        }),
      ).toMatchObject({ products: [{ label: 'Cake' }] });
    });
  });

  describe('edge cases', () => {
    it('trims whitespace on labels and accepts Unicode text', () => {
      const parsed = CreateBoardAssetRequestSchema.parse({
        kind: 'background',
        label: '  ঈদ ব্যাকড্রপ  ',
        imageSrc: 'https://cdn.example.com/bg.png',
        tag: 'created_by_agents',
      });
      expect(parsed.label).toBe('ঈদ ব্যাকড্রপ');
    });
  });

  describe('error cases', () => {
    it('rejects javascript:, data:, http:, protocol-relative, traversal, and blank imageSrc values', () => {
      const bad = [
        '',
        '   ',
        'javascript:alert(1)',
        'data:image/svg+xml;base64,PHN2Zz4=',
        'blob:https://example.com/123',
        'http://cdn.example.com/a.jpg',
        '//cdn.example.com/a.jpg',
        '/demo/../secret.svg',
        '/demo/board/script.js',
        '/other/image.png',
        'https://cdn.example.com/has space.jpg',
      ];
      for (const value of bad) {
        expect(isSafeImageSrc(value), `expected "${value}" to be rejected`).toBe(false);
        expect(SafeImageSrcSchema.safeParse(value).success).toBe(false);
      }
    });

    it('rejects blank change request comments and unknown keys on strict schemas', () => {
      expect(RequestCreativeSetChangesRequestSchema.safeParse({ comment: '   ' }).success).toBe(
        false,
      );
      expect(
        UpdateCreativeItemRequestSchema.safeParse({
          primaryText: 'Hello',
          headline: 'World',
          callToAction: 'order_now',
          extraField: true,
        }).success,
      ).toBe(false);
    });
  });
});
