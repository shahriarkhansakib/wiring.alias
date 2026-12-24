import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  CreativeBoardRepositoryPort,
  CreativeMediaRepositoryPort,
  CreativesRepositoryPort,
} from './domain/ports.js';
import {
  createDrizzleCreativeBoardRepository,
  createDrizzleCreativeMediaRepository,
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
export {
  buildCreativeMediaStorageKey,
  type CreativeMediaExtension,
  type DetectedImageFormat,
  detectImageFormat,
} from './domain/media.js';
export type {
  CreativeBoardRepositoryPort,
  CreativeMediaRepositoryPort,
  CreativesRepositoryPort,
  ObjectStoragePort,
} from './domain/ports.js';
export {
  type BoardAssetRecord,
  type BoardFolderRecord,
  type BoardFolderTextFileRecord,
  type BoardIdeaRecord,
  CLIENT_VISIBLE_CREATIVE_STATUSES,
  type CreativeBoardRecord,
  type CreativeMediaRecord,
  type CreativeRecord,
  type CreativeSetApprovalRecord,
  type CreativeSetRecord,
  type CreativeTemplate,
  type CreativeVisibility,
  isClientVisibleCreativeStatus,
  isStaffInternallyApproved,
} from './domain/types.js';
export { createCreativesRouter } from './http/routes.js';
export {
  createObjectStorageFromEnv,
  type ObjectStorageEnvConfig,
} from './infrastructure/storage-factory.js';
export { createLocalObjectStorage } from './infrastructure/storage-local.js';
export { createR2ObjectStorage, type R2StorageConfig } from './infrastructure/storage-r2.js';

export interface CreativesInfrastructure {
  creativesRepository: CreativesRepositoryPort;
  creativeBoardRepository: CreativeBoardRepositoryPort;
  creativeMediaRepository: CreativeMediaRepositoryPort;
}

export function createCreativesInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): CreativesInfrastructure {
  return {
    creativesRepository: createDrizzleCreativesRepository(db),
    creativeBoardRepository: createDrizzleCreativeBoardRepository(db),
    creativeMediaRepository: createDrizzleCreativeMediaRepository(db),
  };
}
