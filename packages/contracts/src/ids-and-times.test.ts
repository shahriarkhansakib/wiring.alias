import { describe, expect, it } from 'vitest';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';

describe('ids and times', () => {
  describe('happy paths', () => {
    it('accepts a readable fixture id and a generated id', () => {
      expect(EntityIdSchema.parse('org-kanchan-bake-house')).toBe('org-kanchan-bake-house');
      expect(EntityIdSchema.parse('brief-3')).toBe('brief-3');
    });

    it('accepts a time with a +06:00 offset and a Z time', () => {
      expect(IsoDateTimeSchema.parse('2026-11-01T10:00:00+06:00')).toBe(
        '2026-11-01T10:00:00+06:00',
      );
      expect(IsoDateTimeSchema.parse('2026-11-01T04:00:00Z')).toBe('2026-11-01T04:00:00Z');
    });

    it('accepts ordinary text', () => {
      expect(NonBlankTextSchema.parse('Custom cakes')).toBe('Custom cakes');
    });
  });

  describe('edge cases', () => {
    it('accepts a time with milliseconds', () => {
      expect(IsoDateTimeSchema.safeParse('2026-11-01T04:00:00.250Z').success).toBe(true);
    });

    it('accepts Bangla text and text with line breaks', () => {
      expect(NonBlankTextSchema.safeParse('কাস্টম কেক\nঈদের উপহার').success).toBe(true);
    });

    it('accepts very long text', () => {
      expect(NonBlankTextSchema.safeParse('a'.repeat(10_000)).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['a time without an offset', '2026-11-01T10:00:00'],
      ['a date only', '2026-11-01'],
      ['an impossible date', '2026-13-01T10:00:00Z'],
      ['an empty string', ''],
      ['a number', 1_700_000_000_000],
    ])('the time schema rejects %s', (_label, value) => {
      expect(IsoDateTimeSchema.safeParse(value).success).toBe(false);
    });

    it.each([
      ['an empty id', ''],
      ['null', null],
      ['a number', 3],
    ])('the id schema rejects %s', (_label, value) => {
      expect(EntityIdSchema.safeParse(value).success).toBe(false);
    });

    it.each([
      ['empty text', ''],
      ['only spaces', '   '],
      ['only line breaks', '\n\n'],
    ])('the text schema rejects %s', (_label, value) => {
      expect(NonBlankTextSchema.safeParse(value).success).toBe(false);
    });
  });
});
