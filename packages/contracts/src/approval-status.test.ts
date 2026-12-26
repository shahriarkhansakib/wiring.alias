import { describe, expect, it } from 'vitest';
import { ApprovalSideSchema, ApprovalStatusSchema } from './approval-status.js';

const STATUSES = ['draft', 'staff_review', 'client_review', 'changes_requested', 'approved'];

describe('ApprovalStatusSchema', () => {
  describe('happy paths', () => {
    it.each(STATUSES)('accepts %s', (status) => {
      expect(ApprovalStatusSchema.parse(status)).toBe(status);
    });
  });

  describe('edge cases', () => {
    it('lists exactly the five statuses, in approval order', () => {
      expect(ApprovalStatusSchema.options).toEqual(STATUSES);
    });

    it('has two sides, staff first', () => {
      expect(ApprovalSideSchema.options).toEqual(['staff', 'client']);
    });

    it.each(['Approved', 'APPROVED', ' draft', 'draft ', 'staff-review', 'staffReview'])(
      'rejects the near miss %j',
      (value) => {
        expect(ApprovalStatusSchema.safeParse(value).success).toBe(false);
      },
    );
  });

  describe('error cases', () => {
    it.each([
      ['an unknown status', 'published'],
      ['an empty string', ''],
      ['null', null],
      ['undefined', undefined],
      ['a number', 1],
      ['an object', { status: 'approved' }],
    ])('rejects %s', (_label, value) => {
      expect(ApprovalStatusSchema.safeParse(value).success).toBe(false);
    });
  });
});
