import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from './domain/ports.js';
import {
  createDrizzleClientFactsRepository,
  createDrizzleKnowledgeFactsRepository,
} from './infrastructure/facts-repository.js';

export type { FactsUseCases } from './application/use-cases.js';
export { createFactsUseCases } from './application/use-cases.js';
export type {
  ClientFactsRepositoryPort,
  KnowledgeFactsRepositoryPort,
} from './domain/ports.js';
export type {
  AddClientKnowledgeFactInput,
  ClientFactsRecord,
  CreateKnowledgeFactInput,
  DeleteKnowledgeFactInput,
  GetClientFactsInput,
  GetKnowledgeFactInput,
  KnowledgeFactRecord,
  ListKnowledgeFactsInput,
  ListKnowledgeFactsOptions,
  UpdateClientFactInput,
  UpdateKnowledgeFactInput,
} from './domain/types.js';
export { createFactsRouter } from './http/routes.js';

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
