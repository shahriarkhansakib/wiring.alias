import { describe, expect, it } from 'vitest';
import { PlacementSchema } from './budget-plan.js';

describe('PlacementSchema', () => {
  describe('happy paths', () => {
    it.each(['facebook_feed', 'instagram_feed', 'stories'])('accepts %s', (placement) => {
      expect(PlacementSchema.parse(placement)).toBe(placement);
    });
  });

  describe('edge cases', () => {
    it('lists exactly the three placements', () => {
      expect(PlacementSchema.options).toEqual(['facebook_feed', 'instagram_feed', 'stories']);
    });
  });

  describe('error cases', () => {
    it('rejects a placement outside the MVP', () => {
      expect(PlacementSchema.safeParse('reels').success).toBe(false);
    });
  });
});
