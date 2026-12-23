import type { ApprovalStatus, Placement, RunStage } from '@alias/contracts';
import type { AuthenticatedIdentity } from '../../authn/index.js';

export type PlanClientDecision = 'approved' | 'changes_requested';

/** Q1 visibility mode: staff see all versions; clients see only client_review, changes_requested, approved. */
export type PlanVisibility = 'all' | 'client_visible';

export const CLIENT_VISIBLE_PLAN_STATUSES: readonly ApprovalStatus[] = [
  'client_review',
  'changes_requested',
  'approved',
];

export function isClientVisiblePlanStatus(status: ApprovalStatus): boolean {
  return CLIENT_VISIBLE_PLAN_STATUSES.includes(status);
}

export interface PlanAllocationRecord {
  placement: Placement;
  amount: number;
}

export interface BudgetPlanRecord {
  id: string;
  organisationId: string;
  campaignId: string;
  version: number;
  status: ApprovalStatus;
  totalPoisha: number;
  durationDays: number;
  expectedMessagesLow: number;
  expectedMessagesHigh: number;
  allocations: PlanAllocationRecord[];
  researchPoints: string[];
  competitorNotes: string[];
  assumptions: string[];
  createdByUserId: string | null;
  staffApprovedByUserId: string | null;
  staffApprovedAt: Date | null;
  clientDecision: PlanClientDecision | null;
  clientDecidedByUserId: string | null;
  clientDecidedAt: Date | null;
  clientComment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePlanVersionInput {
  campaignId: string;
  status: ApprovalStatus;
  totalPoisha: number;
  durationDays: number;
  expectedMessagesLow: number;
  expectedMessagesHigh: number;
  allocations: readonly PlanAllocationRecord[];
  researchPoints: readonly string[];
  competitorNotes: readonly string[];
  assumptions: readonly string[];
  createdByUserId?: string | null;
}

export interface PlanReadOptions {
  visibility?: PlanVisibility;
}

export interface PlannerQueueRowRecord {
  organisation: { id: string; name: string };
  campaign: { id: string; number: number; name: string; stage: RunStage; startedAt: Date };
  brief: { id: string; version: number; durationDays: number; budget: number };
  plan: BudgetPlanRecord | null;
}

export interface RecordPlanStaffApprovalInput {
  planId: string;
  staffApprovedByUserId: string;
  staffApprovedAt: Date;
  nextStatus: 'staff_review' | 'client_review';
  expectedCurrentStatus?: ApprovalStatus;
}

export interface RecordPlanClientDecisionInput {
  planId: string;
  clientDecision: PlanClientDecision;
  clientDecidedByUserId: string;
  clientDecidedAt: Date;
  clientComment: string | null;
  expectedCurrentStatus?: ApprovalStatus;
}

export interface ApprovePlanInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  planId: string;
  internalOnly?: boolean;
  requestId: string | null;
}

export interface RequestPlanChangesInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  planId: string;
  comment: string;
  requestId: string | null;
}
