import type { KnowledgeSource } from '@alias/contracts';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from '../domain/ports.js';
import type {
  ClientFactsRecord,
  CreateKnowledgeFactInput,
  KnowledgeFactRecord,
  ListKnowledgeFactsOptions,
} from '../domain/types.js';
import { clientFacts, knowledgeFacts } from './schema.js';

function stripUndefinedKeys(data: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

function mapClientFactsRow(row: typeof clientFacts.$inferSelect): ClientFactsRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    data: { ...row.data },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapKnowledgeFactRow(row: typeof knowledgeFacts.$inferSelect): KnowledgeFactRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    statement: row.statement,
    source: row.source as KnowledgeSource,
    createdByUserId: row.createdByUserId,
    learnedAt: row.learnedAt,
  };
}

export function createDrizzleClientFactsRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): ClientFactsRepositoryPort {
  return {
    async findByOrganisation(
      scope: OrganisationScope,
      tx?: TransactionContext,
    ): Promise<ClientFactsRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(clientFacts)
        .where(eq(clientFacts.organisationId, scope.organisationId))
        .limit(1);
      const row = rows[0];
      return row ? mapClientFactsRow(row) : null;
    },

    async mergeData(
      scope: OrganisationScope,
      patch: Record<string, unknown>,
      tx?: TransactionContext,
    ): Promise<ClientFactsRecord> {
      const executor = resolveExecutor(db, tx);
      const cleaned = stripUndefinedKeys(patch);
      const serialized = JSON.stringify(cleaned);

      const rows = await executor
        .insert(clientFacts)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          data: cleaned,
        })
        .onConflictDoUpdate({
          target: clientFacts.organisationId,
          set: {
            data: sql`${clientFacts.data} || ${serialized}::jsonb`,
            updatedAt: new Date(),
          },
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to merge client facts');
      }
      return mapClientFactsRow(row);
    },

    async upsertData(
      scope: OrganisationScope,
      data: Record<string, unknown>,
      tx?: TransactionContext,
    ): Promise<ClientFactsRecord> {
      const executor = resolveExecutor(db, tx);
      const cleaned = stripUndefinedKeys(data);

      const rows = await executor
        .insert(clientFacts)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          data: cleaned,
        })
        .onConflictDoUpdate({
          target: clientFacts.organisationId,
          set: {
            data: cleaned,
            updatedAt: new Date(),
          },
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to upsert client facts');
      }
      return mapClientFactsRow(row);
    },
  };
}

export function createDrizzleKnowledgeFactsRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): KnowledgeFactsRepositoryPort {
  return {
    async create(
      scope: OrganisationScope,
      input: CreateKnowledgeFactInput,
      tx?: TransactionContext,
    ): Promise<KnowledgeFactRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(knowledgeFacts)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          campaignId: input.campaignId ?? null,
          statement: input.statement,
          source: input.source,
          createdByUserId: input.createdByUserId ?? null,
          ...(input.learnedAt ? { learnedAt: input.learnedAt } : {}),
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert knowledge fact');
      }
      return mapKnowledgeFactRow(row);
    },

    async createMany(
      scope: OrganisationScope,
      inputs: readonly CreateKnowledgeFactInput[],
      tx?: TransactionContext,
    ): Promise<KnowledgeFactRecord[]> {
      if (inputs.length === 0) {
        return [];
      }
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(knowledgeFacts)
        .values(
          inputs.map((input) => ({
            id: generateId(),
            organisationId: scope.organisationId,
            campaignId: input.campaignId ?? null,
            statement: input.statement,
            source: input.source,
            createdByUserId: input.createdByUserId ?? null,
            ...(input.learnedAt ? { learnedAt: input.learnedAt } : {}),
          })),
        )
        .returning();
      return rows.map(mapKnowledgeFactRow);
    },

    async listByOrganisation(
      scope: OrganisationScope,
      options?: ListKnowledgeFactsOptions,
      tx?: TransactionContext,
    ): Promise<{ items: KnowledgeFactRecord[]; total: number }> {
      const executor = resolveExecutor(db, tx);
      const conditions = [eq(knowledgeFacts.organisationId, scope.organisationId)];
      if (options?.campaignId) {
        conditions.push(eq(knowledgeFacts.campaignId, options.campaignId));
      }
      const whereClause = and(...conditions);

      const baseQuery = executor
        .select()
        .from(knowledgeFacts)
        .where(whereClause)
        .orderBy(desc(knowledgeFacts.learnedAt), desc(knowledgeFacts.id));

      const [totalRows, rows] = await Promise.all([
        executor.select({ total: count() }).from(knowledgeFacts).where(whereClause),
        options?.limit !== undefined
          ? baseQuery.limit(options.limit).offset(((options.page ?? 1) - 1) * options.limit)
          : baseQuery,
      ]);

      return {
        items: rows.map(mapKnowledgeFactRow),
        total: Number(totalRows[0]?.total ?? 0),
      };
    },

    async findById(
      scope: OrganisationScope,
      factId: string,
      tx?: TransactionContext,
    ): Promise<KnowledgeFactRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(knowledgeFacts)
        .where(
          and(
            eq(knowledgeFacts.organisationId, scope.organisationId),
            eq(knowledgeFacts.id, factId),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapKnowledgeFactRow(row) : null;
    },

    async updateStatement(
      scope: OrganisationScope,
      factId: string,
      statement: string,
      tx?: TransactionContext,
    ): Promise<KnowledgeFactRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .update(knowledgeFacts)
        .set({ statement })
        .where(
          and(
            eq(knowledgeFacts.organisationId, scope.organisationId),
            eq(knowledgeFacts.id, factId),
          ),
        )
        .returning();
      const row = rows[0];
      return row ? mapKnowledgeFactRow(row) : null;
    },

    async deleteById(
      scope: OrganisationScope,
      factId: string,
      tx?: TransactionContext,
    ): Promise<boolean> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .delete(knowledgeFacts)
        .where(
          and(
            eq(knowledgeFacts.organisationId, scope.organisationId),
            eq(knowledgeFacts.id, factId),
          ),
        )
        .returning({ id: knowledgeFacts.id });
      return rows.length > 0;
    },
  };
}
