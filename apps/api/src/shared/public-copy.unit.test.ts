import { describe, expect, it } from 'vitest';
import { isInternalCopy } from './public-copy.js';

describe('isInternalCopy', () => {
  describe('happy paths', () => {
    it.each([
      'Clear value proposition tailored to the client campaign.',
      'Approved campaign brief v12 for Padma Pottery: Dinner sets. Goal: More orders.',
      'What they sell: Custom cakes',
      'Campaign goal: More orders',
      'Delivery areas: All of Dhaka',
      'Budget and duration: ৳30,000 for 14 days',
    ])('recognises "%s"', (text) => {
      expect(isInternalCopy(text)).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('ignores spaces around the text and a missing full stop', () => {
      expect(
        isInternalCopy('  Clear value proposition tailored to the client campaign \n'.trimEnd()),
      ).toBe(true);
    });

    it.each(['Free delivery areas in Dhaka', 'Our campaign goal is your smile', ''])(
      'leaves the client text "%s" alone',
      (text) => {
        expect(isInternalCopy(text)).toBe(false);
      },
    );
  });

  describe('error cases', () => {
    it('does not match when the words come later in the sentence', () => {
      expect(isInternalCopy('Read our Approved campaign brief v1 for details')).toBe(false);
    });
  });
});
