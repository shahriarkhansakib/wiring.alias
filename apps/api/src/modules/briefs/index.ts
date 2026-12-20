import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { BriefRepositoryPort } from './domain/ports.js';
import { createDrizzleBriefRepository } from './infrastructure/brief-repository.js';

export type { BriefRepositoryPort } from './domain/ports.js';
export {
  type BriefClientDecision,
  type BriefReadOptions,
  type BriefRecord,
  type BriefVisibility,
  CLIENT_VISIBLE_BRIEF_STATUSES,
  type CreateBriefVersionInput,
  isClientVisibleBriefStatus,
  type RecordClientDecisionInput,
  type RecordStaffApprovalInput,
} from './domain/types.js';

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
