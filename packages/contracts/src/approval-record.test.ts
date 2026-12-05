import { describe, expect, it } from 'vitest';
import { ApprovalRecordSchema } from './approval-record.js';

const approval = {
  by: 'persona-tanvir',
  side: 'staff',
  decision: 'approved',
  comment: null,
  at: '2026-11-01T11:00:00+06:00',
};

describe('ApprovalRecordSchema', () => {
  describe('happy paths', () => {
    it('accepts a staff approval with no comment', () => {
      expect(ApprovalRecordSchema.parse(approval)).toEqual(approval);
    });

    it('accepts a client change request with its comment', () => {
      const changeRequest = {
        ...approval,
        side: 'client',
        decision: 'changes_requested',
        comment: 'Add cookie boxes for Eid gifts',
      };
      expect(ApprovalRecordSchema.safeParse(changeRequest).success).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('accepts an approval that carries a comment', () => {
      expect(ApprovalRecordSchema.safeParse({ ...approval, comment: 'Looks good' }).success).toBe(
        true,
      );
    });

    it('accepts a Bangla comment with line breaks', () => {
      const bangla = {
        ...approval,
        decision: 'changes_requested',
        comment: 'ঈদের জন্য কুকি বক্স যোগ করুন\nধন্যবাদ',
      };
      expect(ApprovalRecordSchema.safeParse(bangla).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['a change request with no comment', { ...approval, decision: 'changes_requested' }],
      ['a blank comment', { ...approval, decision: 'changes_requested', comment: '   ' }],
      ['an unknown side', { ...approval, side: 'ai' }],
      ['an unknown decision', { ...approval, decision: 'rejected' }],
      ['no time', { ...approval, at: undefined }],
    ])('rejects %s', (_label, value) => {
      expect(ApprovalRecordSchema.safeParse(value).success).toBe(false);
    });
  });
});
