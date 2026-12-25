import { describe, expect, it } from 'vitest';
import { AudienceSchema } from './brief.js';

const audience = {
  areas: ['Dhanmondi', 'Mohammadpur'],
  ageRange: { min: 22, max: 45 },
  interests: ['Baking'],
};

describe('AudienceSchema', () => {
  describe('happy paths', () => {
    it('accepts areas, an age range and interests', () => {
      expect(AudienceSchema.parse(audience)).toEqual(audience);
    });
  });

  describe('edge cases', () => {
    it('accepts no interests and a one-year age range', () => {
      const narrow = { ...audience, interests: [], ageRange: { min: 30, max: 30 } };
      expect(AudienceSchema.safeParse(narrow).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['no areas', { ...audience, areas: [] }],
      ['an age range upside down', { ...audience, ageRange: { min: 45, max: 22 } }],
      ['an age below 13', { ...audience, ageRange: { min: 12, max: 22 } }],
      ['an age above 65', { ...audience, ageRange: { min: 22, max: 66 } }],
    ])('rejects %s', (_label, value) => {
      expect(AudienceSchema.safeParse(value).success).toBe(false);
    });
  });
});
