import type { KnowledgeSource } from '@alias/contracts';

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
