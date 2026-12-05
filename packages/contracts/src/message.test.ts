import { describe, expect, it } from 'vitest';
import { MessageSchema } from './message.js';

const aiQuestion = {
  id: 'message-1',
  conversationId: 'conversation-1',
  author: 'ai',
  staffId: null,
  text: 'What do you sell?',
  sentAt: '2026-11-01T10:00:00+06:00',
  quickReplies: ['Custom cakes', 'Cookie boxes'],
};

describe('MessageSchema', () => {
  describe('happy paths', () => {
    it('accepts an AI question with quick replies', () => {
      expect(MessageSchema.parse(aiQuestion)).toEqual(aiQuestion);
    });

    it('accepts a staff message that names its author', () => {
      const staffMessage = {
        ...aiQuestion,
        author: 'staff',
        staffId: 'persona-tanvir',
        quickReplies: [],
      };
      expect(MessageSchema.safeParse(staffMessage).success).toBe(true);
    });
  });

  describe('edge cases', () => {
    it.each(['client', 'ai', 'system'])('accepts a %s message with no quick replies', (author) => {
      expect(MessageSchema.safeParse({ ...aiQuestion, author, quickReplies: [] }).success).toBe(
        true,
      );
    });

    it('accepts Bangla text with line breaks and a Z time', () => {
      const bangla = { ...aiQuestion, text: 'ধন্যবাদ!\nকাল কথা হবে।', sentAt: '2026-11-01T04:00:00Z' };
      expect(MessageSchema.safeParse(bangla).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['a staff message with no staffId', { ...aiQuestion, author: 'staff', quickReplies: [] }],
      ['a staffId on an AI message', { ...aiQuestion, staffId: 'persona-tanvir' }],
      ['quick replies on a client message', { ...aiQuestion, author: 'client' }],
      ['a blank quick reply', { ...aiQuestion, quickReplies: [' '] }],
      ['blank text', { ...aiQuestion, text: '  ' }],
      ['a time without an offset', { ...aiQuestion, sentAt: '2026-11-01T10:00:00' }],
    ])('rejects %s', (_label, value) => {
      expect(MessageSchema.safeParse(value).success).toBe(false);
    });
  });
});
