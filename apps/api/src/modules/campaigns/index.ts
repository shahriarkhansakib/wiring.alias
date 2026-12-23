import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { CampaignRepositoryPort } from './domain/ports.js';
import { createDrizzleCampaignRepository } from './infrastructure/campaign-repository.js';

export type { CampaignsUseCases } from './application/use-cases.js';
export { createCampaignsUseCases } from './application/use-cases.js';
export type { CampaignRepositoryPort } from './domain/ports.js';
export {
  type ApprovableCampaignStage,
  POST_APPROVAL_CAMPAIGN_STAGE,
} from './domain/stage-transitions.js';
export type {
  CampaignRecord,
  CreateCampaignInput,
  CreateCampaignRecordInput,
  GetCampaignInput,
  ListCampaignsInput,
  RenameCampaignInput,
} from './domain/types.js';
export { createCampaignsRouter } from './http/routes.js';

export interface CampaignsInfrastructure {
  campaignRepository: CampaignRepositoryPort;
}

export function createCampaignsInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): CampaignsInfrastructure {
  return {
    campaignRepository: createDrizzleCampaignRepository(db),
  };
}
