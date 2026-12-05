import { describe, expect, it } from 'vitest';
import { BriefSchema } from './brief.js';

const brief = {
  id: 'brief-1',
  runId: 'run-1',
  version: 1,
  status: 'staff_review',
  approvals: [],
  businessName: 'Kanchan Bake House',
  offer: 'Custom cakes',
  goal: 'More orders through Facebook and Instagram messages',
  audience: {
    areas: ['Dhanmondi', 'Mohammadpur', 'Lalmatia'],
    ageRange: { min: 22, max: 45 },
    interests: ['Baking', 'Birthday parties'],
  },
  budget: 3_000_000,
  durationDays: 14,
  keyMessage: 'Custom cakes, delivered to your door',
  tone: 'Warm and friendly',
};

const at = '2026-11-01T11:00:00Z';

describe('BriefSchema', () => {
  describe('happy paths', () => {
    it('accepts brief v1 in staff review', () => {
      expect(BriefSchema.parse(brief)).toEqual(brief);
    });
  });

  describe('edge cases', () => {
    it('accepts a later version with its approvals', () => {
      const approvedV2 = {
        ...brief,
        version: 2,
        status: 'approved',
        approvals: [
          { by: 'p-1', side: 'staff', decision: 'approved', comment: null, at },
          { by: 'p-2', side: 'client', decision: 'approved', comment: null, at },
        ],
      };
      expect(BriefSchema.safeParse(approvedV2).success).toBe(true);
    });

    it('accepts no interests, a one-year age range and a zero budget', () => {
      const minimal = {
        ...brief,
        budget: 0,
        audience: { areas: ['Sylhet'], ageRange: { min: 30, max: 30 }, interests: [] },
      };
      expect(BriefSchema.safeParse(minimal).success).toBe(true);
    });
  });

  describe('error cases', () => {
    const audience = brief.audience;
    it.each([
      ['version 0', { ...brief, version: 0 }],
      ['a budget with a fraction of a poisha', { ...brief, budget: 30000.5 }],
      ['a negative budget', { ...brief, budget: -1 }],
      ['no area', { ...brief, audience: { ...audience, areas: [] } }],
      [
        'an age range upside down',
        { ...brief, audience: { ...audience, ageRange: { min: 40, max: 20 } } },
      ],
      ['an age under 13', { ...brief, audience: { ...audience, ageRange: { min: 10, max: 20 } } }],
      ['an unknown status', { ...brief, status: 'sent' }],
      ['a blank offer', { ...brief, offer: '' }],
    ])('rejects %s', (_label, value) => {
      expect(BriefSchema.safeParse(value).success).toBe(false);
    });
  });
});
