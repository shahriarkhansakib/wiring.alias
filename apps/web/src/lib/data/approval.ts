import type { ApprovalRecord, ApprovalSide, ApprovalStatus, IsoDateTime } from '@alias/contracts';
import { DemoError } from './errors';

/**
 * The approval lifecycle shared by the brief, the budget plan and the creative set
 * (docs/screen-map.md, the approval state diagram):
 *
 *   draft → staff_review            automatic when a draft is finished (D8): new versions start here
 *   staff_review → client_review     staff approve
 *   client_review → approved         the client approves
 *   client_review → changes_requested  the client requests changes (brief only in the skeleton, D6);
 *                                       the next version starts at draft → staff_review
 *
 * Each function checks the current status, then returns a new version with the new status and one
 * more `ApprovalRecord`. A wrong status throws `invalid_transition`, naming the output, its
 * version and its status.
 */

/** The fields every versioned output has. */
type Versioned = { version: number; status: ApprovalStatus; approvals: ApprovalRecord[] };

function requireStatus(output: Versioned, expected: ApprovalStatus, what: string, step: string) {
  if (output.status !== expected) {
    throw new DemoError(
      'invalid_transition',
      `Can't ${step}: ${what} v${output.version} is "${output.status}", not "${expected}".`,
    );
  }
}

/** Has a staff member internally approved this version while still in `staff_review`? */
export function isStaffInternallyApproved<T extends Versioned>(output: T): boolean {
  return (
    output.status === 'staff_review' &&
    output.approvals.some((record) => record.side === 'staff' && record.decision === 'approved')
  );
}

/** Internal staff sign-off: records staff approval while keeping `staff_review` until sent to client. */
export function staffInternalApprove<T extends Versioned>(
  output: T,
  by: string,
  at: IsoDateTime,
  what: string,
): T {
  requireStatus(output, 'staff_review', what, 'approve it internally');
  if (isStaffInternallyApproved(output)) return output;
  const record: ApprovalRecord = { by, side: 'staff', decision: 'approved', comment: null, at };
  return { ...output, approvals: [...output.approvals, record] };
}

/** staff_review → client_review (sends to client; records staff approval if not already done). */
export function staffApprove<T extends Versioned>(
  output: T,
  by: string,
  at: IsoDateTime,
  what: string,
): T {
  requireStatus(output, 'staff_review', what, 'approve it for Alias');
  if (isStaffInternallyApproved(output)) {
    return { ...output, status: 'client_review' };
  }
  const record: ApprovalRecord = { by, side: 'staff', decision: 'approved', comment: null, at };
  return { ...output, status: 'client_review', approvals: [...output.approvals, record] };
}

/** client_review → approved. */
export function clientApprove<T extends Versioned>(
  output: T,
  by: string,
  at: IsoDateTime,
  what: string,
): T {
  requireStatus(output, 'client_review', what, 'approve it for the client');
  const record: ApprovalRecord = { by, side: 'client', decision: 'approved', comment: null, at };
  return { ...output, status: 'approved', approvals: [...output.approvals, record] };
}

/** Either side's approval, by `side`. */
export function approveOnSide<T extends Versioned>(
  output: T,
  side: ApprovalSide,
  by: string,
  at: IsoDateTime,
  what: string,
): T {
  return side === 'staff'
    ? staffApprove(output, by, at, what)
    : clientApprove(output, by, at, what);
}

/** client_review → changes_requested, with the client's comment (required, D6). */
export function clientRequestChanges<T extends Versioned>(
  output: T,
  by: string,
  comment: string,
  at: IsoDateTime,
  what: string,
): T {
  // The state first: a change request on something already approved is the wrong step, whatever
  // the comment says.
  requireStatus(output, 'client_review', what, 'request changes');
  const trimmed = comment.trim();
  if (trimmed.length === 0) {
    throw new DemoError(
      'empty_comment',
      'Say what should change: a change request needs a comment.',
    );
  }
  const record: ApprovalRecord = {
    by,
    side: 'client',
    decision: 'changes_requested',
    comment: trimmed,
    at,
  };
  return { ...output, status: 'changes_requested', approvals: [...output.approvals, record] };
}

/**
 * Has the client been shown this version? Only once staff approved it (Q1: the client never sees
 * an output staff have not approved). Versions in `draft` or `staff_review` never have.
 */
export function shownToClient(output: Versioned): boolean {
  return (
    output.status !== 'draft' &&
    output.status !== 'staff_review' &&
    output.approvals.some((record) => record.side === 'staff' && record.decision === 'approved')
  );
}
