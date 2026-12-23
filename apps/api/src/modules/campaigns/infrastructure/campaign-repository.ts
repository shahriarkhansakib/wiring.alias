import type { RunStage } from '@alias/contracts';
import { and, count, desc, eq, inArray, max } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { NotFoundError } from '../../../shared/errors.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';
import type { CampaignRepositoryPort } from '../domain/ports.js';
import type { CampaignRecord, CreateCampaignRecordInput } from '../domain/types.js';
import { campaigns } from './schema.js';

function mapCampaignRow(row: typeof campaigns.$inferSelect): CampaignRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    number: row.number,
    name: row.name,
    stage: row.stage as RunStage,
    startedAt: row.startedAt,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createDrizzleCampaignRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): CampaignRepositoryPort {
  return {
    async createNext(
      scope: OrganisationScope,
      input: CreateCampaignRecordInput,
      tx?: TransactionContext,
    ): Promise<CampaignRecord> {
      const executor = resolveExecutor(db, tx);

      // Serialize per-organisation numbering inside the transaction by locking the parent
      // organisation row, so concurrent creates receive sequential numbers without gaps or races.
      const orgRows = await executor
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.id, scope.organisationId))
        .for('update');
      if (!orgRows[0]) {
        throw new NotFoundError('Organisation not found');
      }

      const maxRows = await executor
        .select({ maxNumber: max(campaigns.number) })
        .from(campaigns)
        .where(eq(campaigns.organisationId, scope.organisationId));

      const nextNumber = Number(maxRows[0]?.maxNumber ?? 0) + 1;

      const rows = await executor
        .insert(campaigns)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          number: nextNumber,
          name: input.name,
          stage: input.stage,
          createdByUserId: input.createdByUserId,
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert campaign');
      }
      return mapCampaignRow(row);
    },

    async list(
      scope: OrganisationScope,
      pagination: { page: number; limit: number },
      tx?: TransactionContext,
    ): Promise<{ items: CampaignRecord[]; total: number }> {
      const executor = resolveExecutor(db, tx);
      const offset = (pagination.page - 1) * pagination.limit;

      const [totalRows, rows] = await Promise.all([
        executor
          .select({ total: count() })
          .from(campaigns)
          .where(eq(campaigns.organisationId, scope.organisationId)),
        executor
          .select()
          .from(campaigns)
          .where(eq(campaigns.organisationId, scope.organisationId))
          .orderBy(desc(campaigns.createdAt), desc(campaigns.number), desc(campaigns.id))
          .limit(pagination.limit)
          .offset(offset),
      ]);

      return {
        items: rows.map(mapCampaignRow),
        total: Number(totalRows[0]?.total ?? 0),
      };
    },

    async findById(
      scope: OrganisationScope,
      campaignId: string,
      tx?: TransactionContext,
    ): Promise<CampaignRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(campaigns)
        .where(
          and(eq(campaigns.organisationId, scope.organisationId), eq(campaigns.id, campaignId)),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapCampaignRow(row) : null;
    },

    async updateName(
      scope: OrganisationScope,
      campaignId: string,
      name: string,
      tx?: TransactionContext,
    ): Promise<CampaignRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .update(campaigns)
        .set({ name, updatedAt: new Date() })
        .where(
          and(eq(campaigns.organisationId, scope.organisationId), eq(campaigns.id, campaignId)),
        )
        .returning();
      const row = rows[0];
      return row ? mapCampaignRow(row) : null;
    },

    async updateStage(
      scope: OrganisationScope,
      campaignId: string,
      stage: RunStage,
      tx?: TransactionContext,
      expectedStages?: readonly RunStage[],
    ): Promise<CampaignRecord | null> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(campaigns.organisationId, scope.organisationId),
        eq(campaigns.id, campaignId),
      ];
      if (expectedStages && expectedStages.length > 0) {
        conditions.push(inArray(campaigns.stage, [...expectedStages]));
      }
      const rows = await executor
        .update(campaigns)
        .set({ stage, updatedAt: new Date() })
        .where(and(...conditions))
        .returning();
      const row = rows[0];
      return row ? mapCampaignRow(row) : null;
    },
  };
}
