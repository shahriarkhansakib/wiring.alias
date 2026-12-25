import {
  CREATIVE_ALT_MAX_LENGTH,
  CREATIVE_HEADLINE_MAX_LENGTH,
  CREATIVE_TEXT_MAX_LENGTH,
} from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import {
  CREATIVE_PLACEHOLDER_IMAGE_ALT,
  CREATIVE_PLACEHOLDER_IMAGE_SRC,
  type DeterministicCreativeBriefInput,
  generateDeterministicCreatives,
  regenerateDeterministicCreative,
  stripRevisedFeedbackSuffix,
  truncateCreativeText,
} from './creative-generator.js';

const briefAlpha: DeterministicCreativeBriefInput = {
  businessName: 'Shapla Bookshop',
  offer: '20% off Bangla fiction bundles',
  goal: 'Drive more orders via Facebook Messenger',
  keyMessage: 'Curated local authors delivered in 48 hours',
  tone: 'Warm and friendly',
  audienceAreas: ['Mirpur', 'Uttara', 'Banani'],
};

const briefBeta: DeterministicCreativeBriefInput = {
  businessName: 'Rupsha Solar',
  offer: 'Free rooftop site assessment',
  goal: 'Book home solar consultations',
  keyMessage: 'Cut monthly electricity bills with 5-year warranty',
  tone: 'Direct and urgent',
  audienceAreas: ['Khulna', 'Jashore'],
};

describe('creative generator', () => {
  describe('happy paths', () => {
    it('builds four deterministic creatives (2 feed, 2 story) from the brief with the neutral placeholder', () => {
      const first = generateDeterministicCreatives(briefAlpha);
      const second = generateDeterministicCreatives(briefAlpha);

      expect(first).toEqual(second);
      expect(first).toHaveLength(4);
      expect(first.map((item) => item.placement)).toEqual(['feed', 'feed', 'story', 'story']);

      for (const creative of first) {
        expect(creative.imageSrc).toBe(CREATIVE_PLACEHOLDER_IMAGE_SRC);
        expect(creative.imageAlt).toBe(CREATIVE_PLACEHOLDER_IMAGE_ALT);
        expect(`${creative.headline} ${creative.primaryText}`.toLowerCase()).not.toContain(
          'kanchan',
        );
        expect(`${creative.headline} ${creative.primaryText}`.toLowerCase()).not.toContain('cake');
      }

      expect(first[0]?.headline).toContain('Shapla Bookshop');
      expect(first[0]?.primaryText).toContain('20% off Bangla fiction bundles.');
      expect(first[0]?.primaryText).toContain('Curated local authors delivered in 48 hours.');
      expect(first[0]?.primaryText).toContain('Mirpur, Uttara, Banani');
      for (const creative of first) {
        expect(creative.primaryText).not.toContain('Drive more orders via Facebook Messenger');
        expect(creative.primaryText).not.toContain('..');
      }
    });

    it('punctuates sentences cleanly and uses goal only to choose CTA without quoting it', () => {
      const generated = generateDeterministicCreatives({
        ...briefAlpha,
        offer: '20% off Bangla fiction bundles.',
        goal: 'Drive more website traffic and awareness',
        keyMessage: 'Curated books',
        audienceAreas: ['Dhaka'],
      });
      expect(generated[0]?.primaryText).toContain('Curated books. Available in Dhaka.');
      expect(generated[0]?.primaryText).not.toContain('..');
      for (const creative of generated) {
        expect(creative.primaryText).not.toContain('Drive more website traffic and awareness');
      }
      expect(generated[1]?.callToAction).toBe('learn_more');

      // Whole-word matching: "Facebook" must never match "book".
      const facebookMessages = generateDeterministicCreatives({
        ...briefAlpha,
        goal: 'Get more messages on Facebook',
      });
      expect(facebookMessages[1]?.callToAction).toBe('send_message');
      expect(facebookMessages[1]?.primaryText).toContain('Message us directly to get started.');
      expect(facebookMessages[1]?.primaryText).not.toContain('Place your order today.');

      const facebookAwareness = generateDeterministicCreatives({
        ...briefAlpha,
        goal: 'Facebook page awareness',
      });
      expect(facebookAwareness[1]?.callToAction).toBe('learn_more');
      expect(facebookAwareness[1]?.primaryText).toContain('Get the details today.');
      expect(facebookAwareness[1]?.primaryText).not.toContain('Place your order today.');

      const bookingsGoal = generateDeterministicCreatives({
        ...briefAlpha,
        goal: 'Get more bookings',
      });
      expect(bookingsGoal[1]?.callToAction).toBe('order_now');

      const visitorsGoal = generateDeterministicCreatives({
        ...briefAlpha,
        goal: 'Get more website visitors',
      });
      expect(visitorsGoal[1]?.callToAction).toBe('learn_more');
    });

    it('replaces legacy /demo/kanchan-* images when regenerating', () => {
      const result = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'feed',
        currentVariantIndex: 0,
        currentImageSrc: '/demo/kanchan-custom-cake-feed.svg',
        currentImageAlt: 'Pink birthday cake',
      });
      expect(result.creative.imageSrc).toBe(CREATIVE_PLACEHOLDER_IMAGE_SRC);
      expect(result.creative.imageAlt).toBe(CREATIVE_PLACEHOLDER_IMAGE_ALT);
    });

    it('produces distinct ad copy for different briefs', () => {
      const alpha = generateDeterministicCreatives(briefAlpha);
      const beta = generateDeterministicCreatives(briefBeta);

      expect(alpha[0]?.headline).not.toBe(beta[0]?.headline);
      expect(alpha[0]?.primaryText).not.toBe(beta[0]?.primaryText);
      expect(beta[0]?.headline).toContain('Rupsha Solar');
      expect(beta[0]?.primaryText).toContain('Free rooftop site assessment');
      expect(beta[0]?.primaryText).toContain('Act today — message us now.');
    });

    it('preserves a staff-chosen image and alt text when regenerating', () => {
      const result = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'feed',
        currentVariantIndex: 0,
        currentImageSrc: 'https://cdn.example.com/shapla-custom.png',
        currentImageAlt: 'Stack of Bangla novels on a wooden desk',
      });

      expect(result.variantIndex).toBe(1);
      expect(result.creative.imageSrc).toBe('https://cdn.example.com/shapla-custom.png');
      expect(result.creative.imageAlt).toBe('Stack of Bangla novels on a wooden desk');
      expect(result.creative.headline).toContain('20% off Bangla fiction bundles');
    });

    it('uses feedback only to pick another angle and never includes feedback text in ad copy', () => {
      const secretNote = 'INTERNAL_FEEDBACK_TOKEN make price bigger';
      const result = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'feed',
        currentVariantIndex: 0,
        currentImageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
        currentImageAlt: CREATIVE_PLACEHOLDER_IMAGE_ALT,
        feedback: secretNote,
      });

      expect(result.variantIndex).not.toBe(0);
      expect(result.creative.headline).not.toContain('INTERNAL_FEEDBACK_TOKEN');
      expect(result.creative.primaryText).not.toContain('INTERNAL_FEEDBACK_TOKEN');
      expect(result.creative.imageAlt).not.toContain('INTERNAL_FEEDBACK_TOKEN');
      expect(result.creative.headline).not.toContain('make price bigger');
      expect(result.creative.primaryText).not.toContain('make price bigger');
    });
  });

  describe('edge cases', () => {
    it('strips the internal revised-per-feedback suffix from brief keyMessage', () => {
      expect(
        stripRevisedFeedbackSuffix(
          'Fast local delivery — Revised per feedback: please mention Mirpur only',
        ),
      ).toBe('Fast local delivery');

      const generated = generateDeterministicCreatives({
        ...briefAlpha,
        keyMessage:
          'Curated local authors — Revised per feedback: DO_NOT_SHOW_THIS_CLIENT_COMMENT — Revised per feedback: SECOND_NOTE…',
      });

      for (const creative of generated) {
        expect(creative.primaryText).not.toContain('Revised per feedback');
        expect(creative.primaryText).not.toContain('DO_NOT_SHOW_THIS_CLIENT_COMMENT');
        expect(creative.primaryText).not.toContain('SECOND_NOTE');
      }
      expect(generated[0]?.primaryText).toContain('Curated local authors');
    });

    it.each([
      'Clear value proposition tailored to the client campaign.',
      'Approved campaign brief v1 for Shapla Bookshop: 20% off. Goal: Drive more orders.',
      'Budget and duration: ৳30,000 for 14 days',
    ])('never prints the internal key message "%s" that an older brief saved', (keyMessage) => {
      const brief = { ...briefAlpha, keyMessage };
      const texts = generateDeterministicCreatives(brief).map((item) => item.primaryText);
      for (const currentVariantIndex of [0, 1, 2]) {
        for (const placement of ['feed', 'story'] as const) {
          texts.push(
            regenerateDeterministicCreative({
              brief,
              placement,
              currentVariantIndex,
              currentImageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
              currentImageAlt: CREATIVE_PLACEHOLDER_IMAGE_ALT,
            }).creative.primaryText,
          );
        }
      }
      for (const text of texts) {
        expect(text).not.toMatch(/value proposition|campaign brief|30,000/i);
        expect(text.length).toBeGreaterThan(0);
      }
    });

    it('does not say the offer twice when the key message only repeats it', () => {
      const [feed] = generateDeterministicCreatives({
        ...briefAlpha,
        keyMessage: `${briefAlpha.offer}.`,
      });
      expect(feed?.primaryText.split(briefAlpha.offer)).toHaveLength(2);
    });

    it('truncates long Unicode and emoji text cleanly within field limits without broken surrogates', () => {
      const longUnicode = 'নতুন অফার 🎉 '.repeat(400);
      const generated = generateDeterministicCreatives({
        businessName: longUnicode,
        offer: longUnicode,
        goal: longUnicode,
        keyMessage: longUnicode,
        tone: 'Friendly',
        audienceAreas: ['ঢাকা', 'চট্টগ্রাম'],
      });

      for (const creative of generated) {
        expect(creative.headline.length).toBeLessThanOrEqual(CREATIVE_HEADLINE_MAX_LENGTH);
        expect(creative.primaryText.length).toBeLessThanOrEqual(CREATIVE_TEXT_MAX_LENGTH);
        expect(creative.imageAlt.length).toBeLessThanOrEqual(CREATIVE_ALT_MAX_LENGTH);
        expect(creative.headline.endsWith('…')).toBe(true);
        expect(creative.primaryText.endsWith('…')).toBe(true);
      }

      const exactBoundary = `${'a'.repeat(198)}🎉extra`;
      const truncated = truncateCreativeText(exactBoundary, 200);
      expect(truncated.length).toBeLessThanOrEqual(200);
      expect(() => encodeURIComponent(truncated)).not.toThrow();
    });

    it('handles empty optional brief fields with neutral wording and no demo names', () => {
      const generated = generateDeterministicCreatives({
        businessName: 'Padma Ceramics',
        offer: 'Hand-glazed dinnerware set',
        goal: '   ',
        keyMessage: '',
        tone: '',
        audienceAreas: [],
      });

      for (const creative of generated) {
        expect(creative.headline.length).toBeGreaterThan(0);
        expect(creative.primaryText.length).toBeGreaterThan(0);
        expect(creative.primaryText.toLowerCase()).not.toContain('kanchan');
        expect(creative.primaryText.toLowerCase()).not.toContain('dhanmondi');
      }
    });

    it('keeps placeholder when regenerating a creative whose image is still the placeholder or blank', () => {
      const withPlaceholder = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'story',
        currentVariantIndex: 0,
        currentImageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
        currentImageAlt: 'old alt',
      });
      expect(withPlaceholder.creative.imageSrc).toBe(CREATIVE_PLACEHOLDER_IMAGE_SRC);
      expect(withPlaceholder.creative.imageAlt).toBe(CREATIVE_PLACEHOLDER_IMAGE_ALT);

      const withBlank = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'story',
        currentVariantIndex: 1,
        currentImageSrc: '   ',
        currentImageAlt: '',
      });
      expect(withBlank.creative.imageSrc).toBe(CREATIVE_PLACEHOLDER_IMAGE_SRC);
    });
  });

  describe('error cases', () => {
    it('normalizes negative or out-of-range variant indices without throwing', () => {
      const negative = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'feed',
        currentVariantIndex: -5,
        currentImageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
        currentImageAlt: CREATIVE_PLACEHOLDER_IMAGE_ALT,
      });
      expect(negative.variantIndex).toBeGreaterThanOrEqual(0);
      expect(negative.variantIndex).toBeLessThan(3);

      const large = regenerateDeterministicCreative({
        brief: briefAlpha,
        placement: 'story',
        currentVariantIndex: 99,
        currentImageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
        currentImageAlt: CREATIVE_PLACEHOLDER_IMAGE_ALT,
      });
      expect(large.variantIndex).toBeGreaterThanOrEqual(0);
      expect(large.variantIndex).toBeLessThan(3);
      expect(large.variantIndex).not.toBe(99 % 3);
    });
  });
});
