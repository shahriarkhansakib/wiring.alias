import { describe, expect, it } from 'vitest';
import { KnowledgeFactSchema, KnowledgeSourceSchema } from './knowledge-fact.js';

const fact = {
  id: 'knowledge-fact-1',
  organisationId: 'org-kanchan-bake-house',
  statement: 'Delivers in Dhanmondi, Mohammadpur and Lalmatia',
  source: 'chat',
  learnedAt: '2026-11-01T10:05:00+06:00',
};

describe('KnowledgeFactSchema', () => {
  describe('happy paths', () => {
    it('accepts a fact learned in the chat', () => {
      expect(KnowledgeFactSchema.parse(fact)).toEqual(fact);
    });
  });

  describe('edge cases', () => {
    it('lists the three sources', () => {
      expect(KnowledgeSourceSchema.options).toEqual(['chat', 'brief', 'campaign']);
    });

    it('accepts a Bangla statement', () => {
      const bangla = { ...fact, statement: 'ধানমন্ডিতে ডেলিভারি' };
      expect(KnowledgeFactSchema.safeParse(bangla).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an unknown source', { ...fact, source: 'email' }],
      ['a blank statement', { ...fact, statement: '' }],
      ['a time without an offset', { ...fact, learnedAt: '2026-11-01T10:05:00' }],
    ])('rejects %s', (_label, value) => {
      expect(KnowledgeFactSchema.safeParse(value).success).toBe(false);
    });
  });
});
