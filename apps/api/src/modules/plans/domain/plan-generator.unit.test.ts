import { PLAN_MAX_AMOUNT_POISHA, PLAN_TEXT_MAX_LENGTH } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/errors.js';
import { generateDeterministicPlan, generateDeterministicPlanV2 } from './plan-generator.js';

function makeBrief(overrides: Partial<Parameters<typeof generateDeterministicPlan>[0]> = {}) {
  return {
    businessName: 'Kanchan Bake House',
    offer: 'Custom cakes for birthdays and celebrations, from ৳1,500',
    goal: 'More orders through Facebook and Instagram messages',
    audienceAreas: ['Dhanmondi', 'Mohammadpur', 'Lalmatia'],
    budget: 3_000_000,
    durationDays: 14,
    ...overrides,
  };
}

describe('deterministic budget plan generator', () => {
  describe('happy paths', () => {
    it('matches the scripted mock outputs for the 3 sample briefs and stays deterministic', () => {
      const sample1 = generateDeterministicPlan(makeBrief());
      expect(sample1).toEqual(generateDeterministicPlan(makeBrief()));
      expect(sample1).toMatchObject({
        totalPoisha: 3_000_000,
        durationDays: 14,
        expectedMessagesLow: 150,
        expectedMessagesHigh: 250,
        allocations: [
          { placement: 'facebook_feed', amount: 1_500_000 },
          { placement: 'instagram_feed', amount: 900_000 },
          { placement: 'stories', amount: 600_000 },
        ],
      });
      expect(sample1.researchPoints.length).toBeGreaterThanOrEqual(1);

      const sample2 = generateDeterministicPlan(
        makeBrief({ businessName: 'Shapla Weaves', budget: 4_000_000, durationDays: 14 }),
      );
      expect(sample2).toMatchObject({
        totalPoisha: 4_000_000,
        expectedMessagesLow: 200,
        expectedMessagesHigh: 333,
        allocations: [
          { placement: 'facebook_feed', amount: 2_000_000 },
          { placement: 'instagram_feed', amount: 1_200_000 },
          { placement: 'stories', amount: 800_000 },
        ],
      });

      const sample3 = generateDeterministicPlan(
        makeBrief({ businessName: 'Padma Pottery', budget: 1_000_000, durationDays: 7 }),
      );
      expect(sample3).toMatchObject({
        totalPoisha: 1_000_000,
        durationDays: 7,
        expectedMessagesLow: 50,
        expectedMessagesHigh: 83,
        allocations: [
          { placement: 'facebook_feed', amount: 500_000 },
          { placement: 'instagram_feed', amount: 300_000 },
          { placement: 'stories', amount: 200_000 },
        ],
      });
    });

    it('adds a deterministic revision note to researchPoints for short client comments in v2', () => {
      const v1 = generateDeterministicPlan(makeBrief());
      const v2 = generateDeterministicPlanV2({
        ...makeBrief(),
        clientComment: 'Shift 10% more toward Instagram Stories.',
      });
      expect(v2).toEqual(
        generateDeterministicPlanV2({
          ...makeBrief(),
          clientComment: 'Shift 10% more toward Instagram Stories.',
        }),
      );
      expect(v2.totalPoisha).toBe(v1.totalPoisha);
      expect(v2.allocations).toEqual(v1.allocations);
      expect(v2.researchPoints[1]).toBe(
        `${v1.researchPoints[1]} — Revised per feedback: Shift 10% more toward Instagram Stories.`,
      );
    });
  });

  describe('edge cases', () => {
    it('normalizes newlines and bounds very long or Unicode comments in v2 without breaking surrogates', () => {
      const multiline = generateDeterministicPlanV2({
        ...makeBrief(),
        clientComment: 'Line one\n  Line two\r\nLine three',
      });
      expect(multiline.researchPoints[1]).toContain(
        'Revised per feedback: Line one Line two Line three',
      );
      expect(multiline.researchPoints[1]).not.toMatch(/[\r\n]/);

      const unicodeComment = `বাজেট বাড়াও ${'🎯'.repeat(5)}`;
      const unicodeV2 = generateDeterministicPlanV2({
        ...makeBrief(),
        clientComment: unicodeComment,
      });
      expect(unicodeV2.researchPoints[1]).toContain('বাজেট বাড়াও');
      expect(unicodeV2.researchPoints[1]).toContain('🎯');

      const oversizedUnicode = `Eid focus ${'🎂'.repeat(1500)}`;
      const capped = generateDeterministicPlanV2({
        ...makeBrief(),
        clientComment: oversizedUnicode,
      });
      const lastPoint = capped.researchPoints[1] ?? '';
      expect(lastPoint.length).toBeGreaterThan(0);
      expect(lastPoint.length).toBeLessThanOrEqual(PLAN_TEXT_MAX_LENGTH);
      expect(lastPoint.endsWith('…')).toBe(true);
      expect(() => encodeURIComponent(lastPoint)).not.toThrow();
    });
    it.each([0, 1, 7, 99, PLAN_MAX_AMOUNT_POISHA])(
      'preserves exact sum, non-negative values, and high >= low for %i poisha',
      (budget) => {
        const out = generateDeterministicPlan(makeBrief({ budget }));
        const sum = out.allocations.reduce((acc, line) => acc + line.amount, 0);
        expect(out.totalPoisha).toBe(budget);
        expect(sum).toBe(budget);
        expect(out.allocations.every((line) => line.amount >= 0)).toBe(true);
        expect(out.expectedMessagesLow).toBeGreaterThanOrEqual(0);
        expect(out.expectedMessagesHigh).toBeGreaterThanOrEqual(out.expectedMessagesLow);
      },
    );

    it('preserves Unicode business names and truncates oversized text cleanly', () => {
      const longUnicodeName = `কাঁচান বেক হাউস ${'🎂'.repeat(1200)}`;
      const out = generateDeterministicPlan(makeBrief({ businessName: longUnicodeName }));
      expect(out.researchPoints[0]).toContain('কাঁচান বেক হাউস');
      expect(out.researchPoints.every((line) => line.length <= PLAN_TEXT_MAX_LENGTH)).toBe(true);
    });
  });

  describe('error cases', () => {
    it('throws ValidationError for out-of-range poisha or invalid duration', () => {
      for (const badBudget of [-1, 12.5, PLAN_MAX_AMOUNT_POISHA + 1, Number.MAX_SAFE_INTEGER]) {
        expect(() => generateDeterministicPlan(makeBrief({ budget: badBudget }))).toThrow(
          ValidationError,
        );
      }
      expect(() => generateDeterministicPlan(makeBrief({ durationDays: 0 }))).toThrow(
        ValidationError,
      );
      expect(() => generateDeterministicPlan(makeBrief({ durationDays: -5 }))).toThrow(
        ValidationError,
      );
      expect(() => generateDeterministicPlan(makeBrief({ audienceAreas: [] }))).toThrow(
        ValidationError,
      );
      expect(() => generateDeterministicPlan(makeBrief({ offer: '   ' }))).toThrow(ValidationError);
      expect(() => generateDeterministicPlan(makeBrief({ goal: '   ' }))).toThrow(ValidationError);
      expect(() => generateDeterministicPlan(makeBrief({ audienceAreas: [] }))).toThrow(
        ValidationError,
      );
      expect(() => generateDeterministicPlan(makeBrief({ offer: '   ' }))).toThrow(ValidationError);
      expect(() => generateDeterministicPlan(makeBrief({ goal: '   ' }))).toThrow(ValidationError);
    });
  });
});
