import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { CreativeBoardRepositoryPort, CreativesRepositoryPort } from './domain/ports.js';
import {
  createDrizzleCreativeBoardRepository,
  createDrizzleCreativesRepository,
} from './infrastructure/creatives-repository.js';

export type { CreativesUseCases } from './application/use-cases.js';
export { createCreativesUseCases } from './application/use-cases.js';
export {
  CREATIVE_PLACEHOLDER_IMAGE_ALT,
  CREATIVE_PLACEHOLDER_IMAGE_SRC,
  type DeterministicCreativeBriefInput,
  generateDeterministicCreatives,
  type RegenerateCreativeInput,
  type RegeneratedCreativeResult,
  regenerateDeterministicCreative,
  stripRevisedFeedbackSuffix,
  truncateCreativeText,
} from './domain/creative-generator.js';
export type { CreativeBoardRepositoryPort, CreativesRepositoryPort } from './domain/ports.js';
export {
  type BoardAssetRecord,
  type BoardFolderRecord,
  type BoardFolderTextFileRecord,
  type BoardIdeaRecord,
  CLIENT_VISIBLE_CREATIVE_STATUSES,
  type CreativeBoardRecord,
  type CreativeRecord,
  type CreativeSetApprovalRecord,
  type CreativeSetRecord,
  type CreativeTemplate,
  type CreativeVisibility,
  isClientVisibleCreativeStatus,
  isStaffInternallyApproved,
} from './domain/types.js';
export { createCreativesRouter } from './http/routes.js';

export interface CreativesInfrastructure {
  creativesRepository: CreativesRepositoryPort;
  creativeBoardRepository: CreativeBoardRepositoryPort;
}

export function createCreativesInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): CreativesInfrastructure {
  return {
    creativesRepository: createDrizzleCreativesRepository(db),
    creativeBoardRepository: createDrizzleCreativeBoardRepository(db),
  };
}
