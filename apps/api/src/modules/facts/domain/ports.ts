import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  ClientFactsRecord,
  CreateKnowledgeFactInput,
  KnowledgeFactRecord,
  ListKnowledgeFactsOptions,
} from './types.js';

export interface ClientFactsRepositoryPort {
  findByOrganisation(
    scope: OrganisationScope,
    tx?: TransactionContext,
  ): Promise<ClientFactsRecord | null>;

  mergeData(
    scope: OrganisationScope,
    patch: Record<string, unknown>,
    tx?: TransactionContext,
  ): Promise<ClientFactsRecord>;

  upsertData(
    scope: OrganisationScope,
    data: Record<string, unknown>,
    tx?: TransactionContext,
  ): Promise<ClientFactsRecord>;
}

export interface KnowledgeFactsRepositoryPort {
  create(
    scope: OrganisationScope,
    input: CreateKnowledgeFactInput,
    tx?: TransactionContext,
  ): Promise<KnowledgeFactRecord>;

  createMany(
    scope: OrganisationScope,
    inputs: readonly CreateKnowledgeFactInput[],
    tx?: TransactionContext,
  ): Promise<KnowledgeFactRecord[]>;

  listByOrganisation(
    scope: OrganisationScope,
    options?: ListKnowledgeFactsOptions,
    tx?: TransactionContext,
  ): Promise<{ items: KnowledgeFactRecord[]; total: number }>;

  findById(
    scope: OrganisationScope,
    factId: string,
    tx?: TransactionContext,
  ): Promise<KnowledgeFactRecord | null>;

  updateStatement(
    scope: OrganisationScope,
    factId: string,
    statement: string,
    tx?: TransactionContext,
  ): Promise<KnowledgeFactRecord | null>;

  deleteById(scope: OrganisationScope, factId: string, tx?: TransactionContext): Promise<boolean>;
}
