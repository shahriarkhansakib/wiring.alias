import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from './domain/ports.js';
import {
  createDrizzleClientFactsRepository,
  createDrizzleKnowledgeFactsRepository,
} from './infrastructure/facts-repository.js';

export type {
  ClientFactsRepositoryPort,
  KnowledgeFactsRepositoryPort,
} from './domain/ports.js';
export type {
  ClientFactsRecord,
  CreateKnowledgeFactInput,
  KnowledgeFactRecord,
  ListKnowledgeFactsOptions,
} from './domain/types.js';

export interface FactsInfrastructure {
  clientFactsRepository: ClientFactsRepositoryPort;
  knowledgeFactsRepository: KnowledgeFactsRepositoryPort;
}

export function createFactsInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): FactsInfrastructure {
  return {
    clientFactsRepository: createDrizzleClientFactsRepository(db),
    knowledgeFactsRepository: createDrizzleKnowledgeFactsRepository(db),
  };
}
