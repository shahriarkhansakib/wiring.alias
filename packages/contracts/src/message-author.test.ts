import { describe, expect, it } from 'vitest';
import { MessageAuthorSchema } from './message-author.js';

const AUTHORS = ['client', 'ai', 'staff', 'system'];

describe('MessageAuthorSchema', () => {
  describe('happy paths', () => {
    it.each(AUTHORS)('accepts %s', (author) => {
      expect(MessageAuthorSchema.parse(author)).toBe(author);
    });
  });

  describe('edge cases', () => {
    it('lists exactly the four authors', () => {
      expect(MessageAuthorSchema.options).toEqual(AUTHORS);
    });

    it.each(['AI', 'Client', ' staff', 'system '])('rejects the near miss %j', (value) => {
      expect(MessageAuthorSchema.safeParse(value).success).toBe(false);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an unknown author', 'bot'],
      ['an empty string', ''],
      ['null', null],
      ['undefined', undefined],
      ['a number', 0],
      ['an array', ['ai']],
    ])('rejects %s', (_label, value) => {
      expect(MessageAuthorSchema.safeParse(value).success).toBe(false);
    });
  });
});
