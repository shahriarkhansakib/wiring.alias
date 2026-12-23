import type { KnowledgeSource } from '@alias/contracts';
import type { AuthenticatedIdentity } from '../../authn/index.js';

export interface ClientFactsRecord {
  id: string;
  organisationId: string;
  data: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface KnowledgeFactRecord {
  id: string;
  organisationId: string;
  campaignId: string | null;
  statement: string;
  source: KnowledgeSource;
  createdByUserId: string | null;
  learnedAt: Date;
}

export interface CreateKnowledgeFactInput {
  campaignId?: string | null;
  statement: string;
  source: KnowledgeSource;
  createdByUserId?: string | null;
  learnedAt?: Date;
}

export interface ListKnowledgeFactsOptions {
  campaignId?: string;
  page?: number;
  limit?: number;
}

export interface GetClientFactsInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
}

export interface UpdateClientFactInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  patch: Record<string, unknown>;
  requestId: string | null;
}

export interface ListKnowledgeFactsInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  campaignId?: string;
  page: number;
  limit: number;
}

export interface GetKnowledgeFactInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  factId: string;
}

export interface AddClientKnowledgeFactInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  statement: string;
  campaignId?: string | null;
  source?: KnowledgeSource;
  requestId: string | null;
}

export interface UpdateKnowledgeFactInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  factId: string;
  statement: string;
  requestId: string | null;
}

export interface DeleteKnowledgeFactInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  factId: string;
  requestId: string | null;
}
