import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  BriefQueueItemRecord,
  BriefReadOptions,
  BriefRecord,
  CreateBriefVersionInput,
  RecordClientDecisionInput,
  RecordStaffApprovalInput,
} from './types.js';

export interface BriefRepositoryPort {
  createNextVersion(
    scope: OrganisationScope,
    input: CreateBriefVersionInput,
    tx?: TransactionContext,
  ): Promise<BriefRecord>;

  listByCampaign(
    scope: OrganisationScope,
    campaignId: string,
    options?: BriefReadOptions,
    tx?: TransactionContext,
  ): Promise<BriefRecord[]>;

  findLatestByCampaign(
    scope: OrganisationScope,
    campaignId: string,
    options?: BriefReadOptions,
    tx?: TransactionContext,
  ): Promise<BriefRecord | null>;

  findById(
    scope: OrganisationScope,
    briefId: string,
    options?: BriefReadOptions,
    tx?: TransactionContext,
  ): Promise<BriefRecord | null>;

  findByIdForUpdate(
    scope: OrganisationScope,
    briefId: string,
    tx: TransactionContext,
  ): Promise<BriefRecord | null>;

  recordStaffApproval(
    scope: OrganisationScope,
    input: RecordStaffApprovalInput,
    tx?: TransactionContext,
  ): Promise<BriefRecord | null>;

  recordClientDecision(
    scope: OrganisationScope,
    input: RecordClientDecisionInput,
    tx?: TransactionContext,
  ): Promise<BriefRecord | null>;

  listBriefQueue?(
    organisationIds: readonly string[],
    pagination: { page: number; limit: number },
    tx?: TransactionContext,
  ): Promise<{ items: BriefQueueItemRecord[]; total: number }>;
}
