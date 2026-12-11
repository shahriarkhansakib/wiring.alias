import type { ApprovalRecord, ApprovalStatus } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import {
  approveOnSide,
  clientApprove,
  clientRequestChanges,
  isStaffInternallyApproved,
  shownToClient,
  staffApprove,
  staffInternalApprove,
} from './approval';

const AT = '2026-11-01T11:00:00+06:00';

function output(status: ApprovalStatus, approvals: ApprovalRecord[] = []) {
  return { id: 'brief-2', version: 1, status, approvals, offer: 'Custom cakes' };
}

const staffApproved: ApprovalRecord = {
  by: 'persona-tanvir',
  side: 'staff',
  decision: 'approved',
  comment: null,
  at: AT,
};

describe('the shared approval state machine', () => {
  describe('happy paths', () => {
    it('staff approve: staff_review → client_review, with a staff record', () => {
      const result = staffApprove(output('staff_review'), 'persona-tanvir', AT, 'the brief');
      expect(result.status).toBe('client_review');
      expect(result.approvals).toEqual([staffApproved]);
    });

    it('the client approves: client_review → approved, after the staff record', () => {
      const result = clientApprove(
        output('client_review', [staffApproved]),
        'persona-farzana',
        AT,
        'the brief',
      );
      expect(result.status).toBe('approved');
      expect(result.approvals.map((r) => r.side)).toEqual(['staff', 'client']);
    });

    it('the client requests changes: client_review → changes_requested, with the comment', () => {
      const result = clientRequestChanges(
        output('client_review', [staffApproved]),
        'persona-farzana',
        'Add cookie boxes for Eid gifts',
        AT,
        'the brief',
      );
      expect(result.status).toBe('changes_requested');
      expect(result.approvals.at(-1)).toMatchObject({
        side: 'client',
        decision: 'changes_requested',
        comment: 'Add cookie boxes for Eid gifts',
      });
    });

    it('staffInternalApprove records internal approval without exposing to client until staffApprove sends it', () => {
      const internal = staffInternalApprove(
        output('staff_review'),
        'persona-tanvir',
        AT,
        'the brief',
      );
      expect(internal.status).toBe('staff_review');
      expect(isStaffInternallyApproved(internal)).toBe(true);
      expect(shownToClient(internal)).toBe(false);

      const sent = staffApprove(internal, 'persona-tanvir', AT, 'the brief');
      expect(sent.status).toBe('client_review');
      expect(sent.approvals).toEqual([staffApproved]);
      expect(shownToClient(sent)).toBe(true);
    });

    it('approveOnSide picks the side', () => {
      expect(approveOnSide(output('staff_review'), 'staff', 'p', AT, 'x').status).toBe(
        'client_review',
      );
      expect(approveOnSide(output('client_review'), 'client', 'p', AT, 'x').status).toBe(
        'approved',
      );
    });
  });

  describe('edge cases', () => {
    it('keeps the other fields and never changes the input', () => {
      const before = output('staff_review');
      const after = staffApprove(before, 'persona-tanvir', AT, 'the brief');
      expect(after.offer).toBe('Custom cakes');
      expect(before.status).toBe('staff_review');
      expect(before.approvals).toEqual([]);
    });

    it('trims the comment, and keeps Bangla text and line breaks inside it', () => {
      const comment = '  ঈদের কুকি বক্স যোগ করুন\nধন্যবাদ  ';
      const result = clientRequestChanges(output('client_review'), 'p', comment, AT, 'the brief');
      expect(result.approvals.at(-1)?.comment).toBe('ঈদের কুকি বক্স যোগ করুন\nধন্যবাদ');
    });

    it('a version is shown to the client only once staff approved it (Q1)', () => {
      expect(shownToClient(output('draft'))).toBe(false);
      expect(shownToClient(output('staff_review'))).toBe(false);
      expect(shownToClient(output('client_review', [staffApproved]))).toBe(true);
      expect(shownToClient(output('changes_requested', [staffApproved]))).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each<[string, () => unknown, string]>([
      [
        'staff approving a draft',
        () => staffApprove(output('draft'), 'p', AT, 'the brief'),
        'draft',
      ],
      [
        'staff approving twice',
        () => staffApprove(output('client_review'), 'p', AT, 'the brief'),
        'client_review',
      ],
      [
        'the client approving before staff',
        () => clientApprove(output('staff_review'), 'p', AT, 'the brief'),
        'staff_review',
      ],
      [
        'approving an already approved brief',
        () => clientApprove(output('approved'), 'p', AT, 'the brief'),
        'approved',
      ],
      [
        'approving a closed version',
        () => clientApprove(output('changes_requested'), 'p', AT, 'the brief'),
        'changes_requested',
      ],
      [
        'requesting changes before staff approved',
        () => clientRequestChanges(output('staff_review'), 'p', 'More cake', AT, 'the brief'),
        'staff_review',
      ],
    ])('rejects %s with invalid_transition naming the status', (_label, act, status) => {
      expect(act).toThrowError(
        expect.objectContaining({
          code: 'invalid_transition',
          message: expect.stringContaining(`"${status}"`),
        }),
      );
    });

    it.each(['', '   ', '\n\t'])('rejects the blank comment %j with empty_comment', (comment) => {
      expect(() =>
        clientRequestChanges(output('client_review'), 'p', comment, AT, 'the brief'),
      ).toThrowError(expect.objectContaining({ code: 'empty_comment' }));
    });

    it('a blank change request on an approved version is the wrong step, not a blank comment', () => {
      expect(() =>
        clientRequestChanges(output('approved'), 'p', '  ', AT, 'the brief'),
      ).toThrowError(expect.objectContaining({ code: 'invalid_transition' }));
    });
  });
});
