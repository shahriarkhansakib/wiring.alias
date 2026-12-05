import { describe, expect, it } from 'vitest';
import { BudgetPlanSchema, PlacementSchema } from './budget-plan.js';

const plan = {
  id: 'budget-plan-1',
  runId: 'run-1',
  version: 1,
  status: 'staff_review',
  approvals: [],
  total: 3_000_000,
  durationDays: 14,
  allocations: [
    { placement: 'facebook_feed', amount: 1_500_000 },
    { placement: 'instagram_feed', amount: 900_000 },
    { placement: 'stories', amount: 600_000 },
  ],
  expectedResults: { messages: { low: 150, high: 250 } },
  researchSummary: {
    points: ['Most cake orders arrive between 7 and 10 pm'],
    competitorNotes: ['Competitors offer free delivery above ৳2,000'],
    assumptions: ['Delivery within three areas only'],
  },
};

describe('BudgetPlanSchema', () => {
  describe('happy paths', () => {
    it('accepts the story plan, whose allocations add up to the total', () => {
      expect(BudgetPlanSchema.parse(plan)).toEqual(plan);
    });
  });

  describe('edge cases', () => {
    it('lists the three placements', () => {
      expect(PlacementSchema.options).toEqual(['facebook_feed', 'instagram_feed', 'stories']);
    });

    it('accepts a single allocation and an exact expected result (low equals high)', () => {
      const single = {
        ...plan,
        allocations: [{ placement: 'stories', amount: 3_000_000 }],
        expectedResults: { messages: { low: 200, high: 200 } },
      };
      expect(BudgetPlanSchema.safeParse(single).success).toBe(true);
    });

    it('accepts empty competitor notes and assumptions', () => {
      const research = { ...plan.researchSummary, competitorNotes: [], assumptions: [] };
      expect(BudgetPlanSchema.safeParse({ ...plan, researchSummary: research }).success).toBe(true);
    });
  });

  describe('error cases', () => {
    const twiceStories = [
      { placement: 'stories', amount: 1_500_000 },
      { placement: 'stories', amount: 1_500_000 },
    ];
    it.each([
      ['allocations that do not add up', { ...plan, allocations: plan.allocations.slice(1) }],
      ['the same placement twice', { ...plan, allocations: twiceStories }],
      ['no allocations', { ...plan, total: 0, allocations: [] }],
      [
        'an expected range upside down',
        { ...plan, expectedResults: { messages: { low: 250, high: 150 } } },
      ],
      [
        'an unknown placement',
        { ...plan, allocations: [{ placement: 'reels', amount: 3_000_000 }] },
      ],
      [
        'research with no points',
        { ...plan, researchSummary: { ...plan.researchSummary, points: [] } },
      ],
    ])('rejects %s', (_label, value) => {
      expect(BudgetPlanSchema.safeParse(value).success).toBe(false);
    });
  });
});
