import type { RunStage } from '@alias/contracts';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type { CampaignRecord, CreateCampaignRecordInput } from './types.js';

export interface CampaignRepositoryPort {
  createNext(
    scope: OrganisationScope,
    input: CreateCampaignRecordInput,
    tx?: TransactionContext,
  ): Promise<CampaignRecord>;

  list(
    scope: OrganisationScope,
    pagination: { page: number; limit: number },
    tx?: TransactionContext,
  ): Promise<{ items: CampaignRecord[]; total: number }>;

  findById(
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ): Promise<CampaignRecord | null>;

  updateName(
    scope: OrganisationScope,
    campaignId: string,
    name: string,
    tx?: TransactionContext,
  ): Promise<CampaignRecord | null>;

  updateStage(
    scope: OrganisationScope,
    campaignId: string,
    stage: RunStage,
    tx?: TransactionContext,
    expectedStages?: readonly RunStage[],
  ): Promise<CampaignRecord | null>;
}
