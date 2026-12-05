import { describe, expect, it } from 'vitest';
import { ConversationSchema, ConversationStateSchema } from './conversation.js';

const conversation = {
  id: 'conversation-1',
  organisationId: 'org-kanchan-bake-house',
  runId: 'run-1',
  state: 'staff_handling',
  assignedStaffId: 'persona-tanvir',
};

describe('ConversationSchema', () => {
  describe('happy paths', () => {
    it('accepts a conversation a staff member took over', () => {
      expect(ConversationSchema.parse(conversation)).toEqual(conversation);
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

    it('lists the three states', () => {
      expect(ConversationStateSchema.options).toEqual([
        'ai_handling',
        'staff_handling',
        'waiting_for_staff',
      ]);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an unknown state', { ...conversation, state: 'closed' }],
      ['a missing organisation field', { ...conversation, organisationId: undefined }],
      ['an empty run id', { ...conversation, runId: '' }],
    ])('rejects %s', (_label, value) => {
      expect(ConversationSchema.safeParse(value).success).toBe(false);
    });
  });
});
