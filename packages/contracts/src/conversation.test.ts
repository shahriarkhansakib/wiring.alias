import { describe, expect, it } from 'vitest';
import { ConversationChannelSchema, ConversationStateSchema } from './conversation.js';

describe('conversation enums', () => {
  describe('happy paths', () => {
    it.each(['website', 'whatsapp', 'messenger', 'instagram'])(
      'accepts the %s channel',
      (channel) => {
        expect(ConversationChannelSchema.parse(channel)).toBe(channel);
      },
    );
  });

  describe('edge cases', () => {
    it('lists exactly the three states', () => {
      expect(ConversationStateSchema.options).toEqual([
        'ai_handling',
        'staff_handling',
        'waiting_for_staff',
      ]);
    });
  });

  describe('error cases', () => {
    it('rejects an unknown state and an unknown channel', () => {
      expect(ConversationStateSchema.safeParse('closed').success).toBe(false);
      expect(ConversationChannelSchema.safeParse('telegram').success).toBe(false);
    });
  });
});
