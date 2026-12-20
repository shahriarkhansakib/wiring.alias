import type { ApprovalStatus } from '@alias/contracts';

export type BriefClientDecision = 'approved' | 'changes_requested';

/**
 * Q1 visibility mode for reading briefs:
 * - `all`: staff view; includes `draft` and `staff_review` versions.
 * - `client_visible`: client view; returns only versions approved by staff for the client
 *   (`client_review`, `changes_requested`, `approved`).
 */
export type BriefVisibility = 'all' | 'client_visible';

export const CLIENT_VISIBLE_BRIEF_STATUSES: readonly ApprovalStatus[] = [
  'client_review',
  'changes_requested',
  'approved',
];

export function isClientVisibleBriefStatus(status: ApprovalStatus): boolean {
  return CLIENT_VISIBLE_BRIEF_STATUSES.includes(status);
}

export interface BriefRecord {
  id: string;
  organisationId: string;
  campaignId: string;
  version: number;
  status: ApprovalStatus;
  businessName: string;
  offer: string;
  goal: string;
  audienceAreas: string[];
  audienceAgeMin: number;
  audienceAgeMax: number;
  audienceInterests: string[];
  budget: number;
  durationDays: number;
  keyMessage: string;
  tone: string;
  createdByUserId: string | null;
  staffApprovedByUserId: string | null;
  staffApprovedAt: Date | null;
  clientDecision: BriefClientDecision | null;
  clientDecidedByUserId: string | null;
  clientDecidedAt: Date | null;
  clientComment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBriefVersionInput {
  campaignId: string;
  status: ApprovalStatus;
  businessName: string;
  offer: string;
  goal: string;
  audienceAreas: readonly string[];
  audienceAgeMin: number;
  audienceAgeMax: number;
  audienceInterests: readonly string[];
  budget: number;
  durationDays: number;
  keyMessage: string;
  tone: string;
  createdByUserId?: string | null;
}

export interface BriefReadOptions {
  visibility?: BriefVisibility;
}

export interface RecordStaffApprovalInput {
  briefId: string;
  staffApprovedByUserId: string;
  staffApprovedAt: Date;
  nextStatus: 'staff_review' | 'client_review';
  expectedCurrentStatus?: ApprovalStatus;
}

export interface RecordClientDecisionInput {
  briefId: string;
  clientDecision: BriefClientDecision;
  clientDecidedByUserId: string;
  clientDecidedAt: Date;
  clientComment: string | null;
  expectedCurrentStatus?: ApprovalStatus;
}
