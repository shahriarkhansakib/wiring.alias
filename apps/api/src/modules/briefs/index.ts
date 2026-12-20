import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { BriefRepositoryPort } from './domain/ports.js';
import { createDrizzleBriefRepository } from './infrastructure/brief-repository.js';

export type { BriefsUseCases } from './application/use-cases.js';
export { createBriefsUseCases } from './application/use-cases.js';
export type { BriefRepositoryPort } from './domain/ports.js';
export {
  type ApproveBriefInput,
  type BriefClientDecision,
  type BriefReadOptions,
  type BriefRecord,
  type BriefVisibility,
  CLIENT_VISIBLE_BRIEF_STATUSES,
  type CreateBriefVersionInput,
  type GenerateBriefInput,
  type GetBriefInput,
  type GetLatestBriefInput,
  isClientVisibleBriefStatus,
  type ListBriefsInput,
  type RecordClientDecisionInput,
  type RecordStaffApprovalInput,
  type RequestBriefChangesInput,
} from './domain/types.js';
export { createBriefsRouter } from './http/routes.js';

export interface BriefsInfrastructure {
  briefRepository: BriefRepositoryPort;
}

export function createBriefsInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): BriefsInfrastructure {
  return {
    briefRepository: createDrizzleBriefRepository(db),
  };
}
