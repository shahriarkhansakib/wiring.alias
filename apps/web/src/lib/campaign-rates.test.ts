import { describe, expect, it } from 'vitest';
import { clickThroughRate, costPerClick } from './campaign-rates';

// The story's results (docs/screen-map.md, step 7): ৳28,450, 182,400 impressions, 3,720 clicks.
const STORY = { spend: 2_845_000, impressions: 182_400, clicks: 3_720 };

describe('campaign rates', () => {
  describe('happy paths', () => {
    it('CTR of the story is 2.04 %', () => {
      expect(clickThroughRate(STORY)?.toFixed(4)).toBe('0.0204');
    });

    it('CPC of the story is ৳7.65 (765 poisha)', () => {
      expect(costPerClick(STORY)).toBe(765);
    });
  });

  describe('edge cases', () => {
    it('no impressions yet: no CTR', () => {
      expect(clickThroughRate({ impressions: 0, clicks: 0 })).toBeNull();
    });

    it('no clicks yet: no CPC, even with spend', () => {
      expect(costPerClick({ spend: 10_000, clicks: 0 })).toBeNull();
    });

    it('CPC rounds to whole poisha', () => {
      expect(costPerClick({ spend: 1_000, clicks: 3 })).toBe(333);
      expect(costPerClick({ spend: 2_000, clicks: 3 })).toBe(667);
    });

    it('every impression clicked is a CTR of 1', () => {
      expect(clickThroughRate({ impressions: 5, clicks: 5 })).toBe(1);
    });
  });

  describe('error cases', () => {
    // The contract rejects impossible metrics (more clicks than impressions, negative counts), so
    // these helpers never see them; dividing by zero is the only case they guard.
    it('never returns NaN or Infinity for zero counts', () => {
      expect(clickThroughRate({ impressions: 0, clicks: 3 })).toBeNull();
      expect(costPerClick({ spend: 0, clicks: 0 })).toBeNull();
    });
  });
});
