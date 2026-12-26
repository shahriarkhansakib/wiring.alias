import { z } from 'zod';

/**
 * Where an output (a brief, a budget plan, a set of creatives) is in its approval. Every output is
 * approved by Alias staff first, then by the client (see "Approvals" in the root AGENTS.md).
 *
 * - `draft`: being written (by the AI or staff); nobody has been asked to approve it yet.
 * - `staff_review`: waiting for an Alias staff member to check it. Staff always check first.
 * - `client_review`: staff approved it; now waiting for the client.
 * - `changes_requested`: staff or the client asked for changes; the next revision is a new version.
 * - `approved`: the client approved it, after staff did. This version is final.
 */
export const ApprovalStatusSchema = z
  .enum(['draft', 'staff_review', 'client_review', 'changes_requested', 'approved'])
  .describe('Approval stage of an output: staff approve first, then the client');
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

/** Which side decides: Alias staff (always first) or the client. */
export const ApprovalSideSchema = z
  .enum(['staff', 'client'])
  .describe('staff approve first, then the client');
export type ApprovalSide = z.infer<typeof ApprovalSideSchema>;
