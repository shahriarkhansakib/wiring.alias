import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  BudgetPlanRecord,
  CreatePlanVersionInput,
  PlannerQueueRowRecord,
  PlanReadOptions,
  RecordPlanClientDecisionInput,
  RecordPlanStaffApprovalInput,
} from './types.js';

export interface PlanRepositoryPort {
  createNextVersion(
    scope: OrganisationScope,
    input: CreatePlanVersionInput,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord>;

  listByCampaign(
    scope: OrganisationScope,
    campaignId: string,
    options?: PlanReadOptions,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord[]>;

  findLatestByCampaign(
    scope: OrganisationScope,
    campaignId: string,
    options?: PlanReadOptions,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord | null>;

  findById(
    scope: OrganisationScope,
    planId: string,
    options?: PlanReadOptions,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord | null>;

  findByIdForUpdate(
    scope: OrganisationScope,
    planId: string,
    tx: TransactionContext,
  ): Promise<BudgetPlanRecord | null>;

  recordStaffApproval(
    scope: OrganisationScope,
    input: RecordPlanStaffApprovalInput,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord | null>;

  recordClientDecision(
    scope: OrganisationScope,
    input: RecordPlanClientDecisionInput,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord | null>;

  listPlannerQueue(
    organisationIds: readonly string[],
    query: { page: number; limit: number; waitingForStaff?: boolean },
    tx?: TransactionContext,
  ): Promise<{ items: PlannerQueueRowRecord[]; total: number }>;

  hasApprovedForCampaign(
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<boolean>;

  findLatestApprovedByCampaign(
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<BudgetPlanRecord | null>;
}
