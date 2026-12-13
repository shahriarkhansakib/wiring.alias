import { describe, expect, it } from 'vitest';
import {
  ConversationChannelSchema,
  ConversationReadSchema,
  ConversationSchema,
  ConversationStateSchema,
} from './conversation.js';

const conversation = {
  id: 'conversation-1',
  organisationId: 'org-kanchan-bake-house',
  runId: 'run-1',
  channel: 'website' as const,
  state: 'staff_handling' as const,
  assignedStaffId: 'persona-tanvir',
};

describe('ConversationSchema', () => {
  describe('happy paths', () => {
    it('accepts a conversation a staff member took over', () => {
      expect(ConversationSchema.parse(conversation)).toEqual(conversation);
    });

    it('accepts all four channels and a valid ConversationRead record', () => {
      for (const channel of ['website', 'whatsapp', 'messenger', 'instagram'] as const) {
        expect(ConversationChannelSchema.parse(channel)).toBe(channel);
      }
      const read = {
        conversationId: 'conversation-1',
        staffId: 'persona-tanvir',
        lastReadAt: '2026-11-01T10:00:00+06:00',
      };
      expect(ConversationReadSchema.parse(read)).toEqual(read);
    });
  });

  describe('edge cases', () => {
    it('accepts a visitor intake with no organisation, run or staff yet', () => {
      const visitorIntake = {
        ...conversation,
        organisationId: null,
        runId: null,
        state: 'ai_handling',
        assignedStaffId: null,
      };
      expect(ConversationSchema.safeParse(visitorIntake).success).toBe(true);
    });

    it('lists the three states and four channels', () => {
      expect(ConversationStateSchema.options).toEqual([
        'ai_handling',
        'staff_handling',
        'waiting_for_staff',
      ]);
      expect(ConversationChannelSchema.options).toEqual([
        'website',
        'whatsapp',
        'messenger',
        'instagram',
      ]);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an unknown state', { ...conversation, state: 'closed' }],
      ['an unknown channel', { ...conversation, channel: 'telegram' }],
      ['a missing organisation field', { ...conversation, organisationId: undefined }],
      ['an empty run id', { ...conversation, runId: '' }],
    ])('rejects %s', (_label, value) => {
      expect(ConversationSchema.safeParse(value).success).toBe(false);
    });

    it('rejects a ConversationRead without a timezone offset', () => {
      expect(
        ConversationReadSchema.safeParse({
          conversationId: 'conversation-1',
          staffId: 'persona-tanvir',
          lastReadAt: '2026-11-01T10:00:00',
        }).success,
      ).toBe(false);
    });
  });
});
