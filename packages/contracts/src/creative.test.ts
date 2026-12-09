import { describe, expect, it } from 'vitest';
import { CallToActionSchema, CreativeSchema } from './creative.js';

const creative = {
  id: 'creative-1',
  placement: 'feed',
  imageSrc: '/demo/kanchan-custom-cake-feed.svg',
  imageAlt: 'A two-tier birthday cake on a pink background',
  primaryText: 'Custom cakes for every celebration, delivered in Dhanmondi.',
  headline: 'Order your custom cake',
  callToAction: 'send_message',
};

describe('CreativeSchema', () => {
  describe('happy paths', () => {
    it('accepts a Feed creative', () => {
      expect(CreativeSchema.parse(creative)).toEqual(creative);
    });

    it('accepts a Story creative', () => {
      expect(CreativeSchema.safeParse({ ...creative, placement: 'story' }).success).toBe(true);
    });

    it('accepts optional textAlign and scrim style fields', () => {
      const styled = { ...creative, textAlign: 'center' as const, scrim: true };
      expect(CreativeSchema.parse(styled)).toEqual(styled);
    });
  });

  describe('edge cases', () => {
    it('lists the three calls to action', () => {
      expect(CallToActionSchema.options).toEqual(['send_message', 'order_now', 'learn_more']);
    });

    it('accepts Bangla copy', () => {
      const bangla = { ...creative, headline: 'আপনার কেক অর্ডার করুন' };
      expect(CreativeSchema.safeParse(bangla).success).toBe(true);
    });

    it('accepts every textAlign option with scrim false', () => {
      for (const textAlign of ['left', 'center', 'right'] as const) {
        expect(CreativeSchema.safeParse({ ...creative, textAlign, scrim: false }).success).toBe(
          true,
        );
      }
    });
  });

  describe('error cases', () => {
    it.each([
      ['a remote image', { ...creative, imageSrc: 'https://example.com/cake.svg' }],
      ['a PNG', { ...creative, imageSrc: '/demo/cake.png' }],
      ['a path outside /demo/', { ...creative, imageSrc: '/images/cake.svg' }],
      ['a path that climbs out', { ...creative, imageSrc: '/demo/../secret.svg' }],
      ['an empty alt text', { ...creative, imageAlt: '' }],
      ['a video placement', { ...creative, placement: 'reel' }],
      ['an unknown call to action', { ...creative, callToAction: 'buy' }],
      ['an invalid textAlign', { ...creative, textAlign: 'justify' }],
      ['a non-boolean scrim', { ...creative, scrim: 'yes' }],
    ])('rejects %s', (_label, value) => {
      expect(CreativeSchema.safeParse(value).success).toBe(false);
    });
  });
});
