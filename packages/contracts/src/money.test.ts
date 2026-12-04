import { describe, expect, it } from 'vitest';
import { BdtAmountSchema, formatBdt } from './money.js';

describe('money', () => {
  describe('happy paths', () => {
    it('accepts a whole number of poisha', () => {
      expect(BdtAmountSchema.parse(125000)).toBe(125000);
    });

    it('formats 125000 poisha as ৳1,250.00', () => {
      expect(formatBdt(125000)).toBe('৳1,250.00');
    });

    it('formats one taka', () => {
      expect(formatBdt(100)).toBe('৳1.00');
    });
  });

  describe('edge cases', () => {
    it('accepts and formats zero', () => {
      expect(BdtAmountSchema.parse(0)).toBe(0);
      expect(formatBdt(0)).toBe('৳0.00');
    });

    it('formats amounts below one taka', () => {
      expect(formatBdt(5)).toBe('৳0.05');
      expect(formatBdt(99)).toBe('৳0.99');
    });

    it('groups thousands, lakhs and crores', () => {
      expect(formatBdt(99_900)).toBe('৳999.00');
      expect(formatBdt(100_000)).toBe('৳1,000.00');
      expect(formatBdt(99_999_900)).toBe('৳9,99,999.00');
      expect(formatBdt(10_000_000)).toBe('৳1,00,000.00');
      expect(formatBdt(1_000_000_000)).toBe('৳1,00,00,000.00');
      expect(formatBdt(1_234_567_890)).toBe('৳1,23,45,678.90');
    });

    it('accepts and formats the largest safe integer', () => {
      expect(formatBdt(Number.MAX_SAFE_INTEGER)).toBe('৳9,00,71,99,25,47,409.91');
    });
  });

  describe('error cases', () => {
    const invalid: [string, unknown][] = [
      ['a negative number', -1],
      ['a fraction of a poisha', 12.5],
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
      ['a number past the safe-integer range', Number.MAX_SAFE_INTEGER + 1],
      ['a numeric string', '125000'],
      ['null', null],
      ['undefined', undefined],
    ];

    it.each(invalid)('the schema rejects %s', (_label, value) => {
      expect(BdtAmountSchema.safeParse(value).success).toBe(false);
    });

    it.each(invalid)('formatBdt throws on %s', (_label, value) => {
      expect(() => formatBdt(value as number)).toThrow();
    });
  });
});
