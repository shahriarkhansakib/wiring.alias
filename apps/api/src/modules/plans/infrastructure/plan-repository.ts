import type { ApprovalStatus, RunStage } from '@alias/contracts';
import { and, asc, count, desc, eq, inArray, max, type SQL, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { databaseErrorCode } from '../../../db/connection-error.js';
import { resolveExecutor } from '../../../db/executor.js';
import { ConflictError, NotFoundError } from '../../../shared/errors.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import { briefs } from '../../briefs/infrastructure/schema.js';
import { campaigns } from '../../campaigns/infrastructure/schema.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';
import type { PlanRepositoryPort } from '../domain/ports.js';
import {
  type BudgetPlanRecord,
  CLIENT_VISIBLE_PLAN_STATUSES,
  type CreatePlanVersionInput,
  type PlanClientDecision,
  type PlannerQueueRowRecord,
  type PlanReadOptions,
  type PlanVisibility,
  type RecordPlanClientDecisionInput,
  type RecordPlanStaffApprovalInput,
} from '../domain/types.js';
import { budgetPlans } from './schema.js';

function mapPlanRow(row: typeof budgetPlans.$inferSelect): BudgetPlanRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    version: row.version,
    status: row.status as ApprovalStatus,
    totalPoisha: row.totalPoisha,
    durationDays: row.durationDays,
    expectedMessagesLow: row.expectedMessagesLow,
    expectedMessagesHigh: row.expectedMessagesHigh,
    allocations: row.allocations.map((line) => ({ ...line })),
    researchPoints: [...row.researchPoints],
    competitorNotes: [...row.competitorNotes],
    assumptions: [...row.assumptions],
    createdByUserId: row.createdByUserId,
    staffApprovedByUserId: row.staffApprovedByUserId,
    staffApprovedAt: row.staffApprovedAt,
    clientDecision: row.clientDecision as PlanClientDecision | null,
    clientDecidedByUserId: row.clientDecidedByUserId,
    clientDecidedAt: row.clientDecidedAt,
    clientComment: row.clientComment,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function scopedWhere(scope: OrganisationScope, extra: SQL, visibility?: PlanVisibility) {
  const filters: SQL[] = [eq(budgetPlans.organisationId, scope.organisationId), extra];
  if (visibility === 'client_visible') {
    filters.push(inArray(budgetPlans.status, [...CLIENT_VISIBLE_PLAN_STATUSES]));
  }
  return and(...filters);
}

function firstPerCampaign<TRow extends { campaignId: string }, TValue>(
  rows: readonly TRow[],
  mapRow: (row: TRow) => TValue,
): Map<string, TValue> {
  const out = new Map<string, TValue>();
  for (const row of rows) {
    if (!out.has(row.campaignId)) out.set(row.campaignId, mapRow(row));
  }
  return out;
}

export function createDrizzlePlanRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): PlanRepositoryPort {
  return {
    async createNextVersion(
      scope: OrganisationScope,
      input: CreatePlanVersionInput,
      tx?: TransactionContext,
    ): Promise<BudgetPlanRecord> {
      const executor = resolveExecutor(db, tx);
      const campaignFilter = and(
        eq(campaigns.organisationId, scope.organisationId),
        eq(campaigns.id, input.campaignId),
      );
      const [campaign] = await executor
        .select({ id: campaigns.id })
        .from(campaigns)
        .where(campaignFilter)
        .for('update');
      if (!campaign) throw new NotFoundError('Campaign not found');

      const [maxRow] = await executor
        .select({ maxVersion: max(budgetPlans.version) })
        .from(budgetPlans)
        .where(scopedWhere(scope, eq(budgetPlans.campaignId, input.campaignId)));
      const version = Number(maxRow?.maxVersion ?? 0) + 1;

      try {
        const [row] = await executor
          .insert(budgetPlans)
          .values({
            id: generateId(),
            organisationId: scope.organisationId,
            campaignId: input.campaignId,
            version,
            status: input.status,
            totalPoisha: input.totalPoisha,
            durationDays: input.durationDays,
            expectedMessagesLow: input.expectedMessagesLow,
            expectedMessagesHigh: input.expectedMessagesHigh,
            allocations: input.allocations.map((line) => ({ ...line })),
            researchPoints: [...input.researchPoints],
            competitorNotes: [...input.competitorNotes],
            assumptions: [...input.assumptions],
            createdByUserId: input.createdByUserId ?? null,
          })
          .returning();
        if (!row) throw new Error('Failed to insert budget plan');
        return mapPlanRow(row);
      } catch (error) {
        if (databaseErrorCode(error) === '23505') {
          throw new ConflictError('A budget plan version already exists for this campaign');
        }
        throw error;
      }
    },

    async listByCampaign(scope, campaignId, options?: PlanReadOptions, tx?: TransactionContext) {
      const rows = await resolveExecutor(db, tx)
        .select()
        .from(budgetPlans)
        .where(scopedWhere(scope, eq(budgetPlans.campaignId, campaignId), options?.visibility))
        .orderBy(asc(budgetPlans.version));
      return rows.map(mapPlanRow);
    },

    async findLatestByCampaign(
      scope,
      campaignId,
      options?: PlanReadOptions,
      tx?: TransactionContext,
    ) {
      const [row] = await resolveExecutor(db, tx)
        .select()
        .from(budgetPlans)
        .where(scopedWhere(scope, eq(budgetPlans.campaignId, campaignId), options?.visibility))
        .orderBy(desc(budgetPlans.version))
        .limit(1);
      return row ? mapPlanRow(row) : null;
    },

    async findById(scope, planId, options?: PlanReadOptions, tx?: TransactionContext) {
      const [row] = await resolveExecutor(db, tx)
        .select()
        .from(budgetPlans)
        .where(scopedWhere(scope, eq(budgetPlans.id, planId), options?.visibility))
        .limit(1);
      return row ? mapPlanRow(row) : null;
    },

    async findByIdForUpdate(scope, planId, tx: TransactionContext) {
      const [row] = await resolveExecutor(db, tx)
        .select()
        .from(budgetPlans)
        .where(scopedWhere(scope, eq(budgetPlans.id, planId)))
        .for('update')
        .limit(1);
      return row ? mapPlanRow(row) : null;
    },

    async recordStaffApproval(
      scope: OrganisationScope,
      input: RecordPlanStaffApprovalInput,
      tx?: TransactionContext,
    ) {
      const conditions = [
        eq(budgetPlans.organisationId, scope.organisationId),
        eq(budgetPlans.id, input.planId),
      ];
      if (input.expectedCurrentStatus) {
        conditions.push(eq(budgetPlans.status, input.expectedCurrentStatus));
      }

      const [row] = await resolveExecutor(db, tx)
        .update(budgetPlans)
        .set({
          status: input.nextStatus,
          staffApprovedByUserId: input.staffApprovedByUserId,
          staffApprovedAt: input.staffApprovedAt,
          updatedAt: new Date(),
        })
        .where(and(...conditions))
        .returning();
      return row ? mapPlanRow(row) : null;
    },

    async recordClientDecision(
      scope: OrganisationScope,
      input: RecordPlanClientDecisionInput,
      tx?: TransactionContext,
    ) {
      const conditions = [
        eq(budgetPlans.organisationId, scope.organisationId),
        eq(budgetPlans.id, input.planId),
      ];
      if (input.expectedCurrentStatus) {
        conditions.push(eq(budgetPlans.status, input.expectedCurrentStatus));
      }

      const [row] = await resolveExecutor(db, tx)
        .update(budgetPlans)
        .set({
          status: input.clientDecision,
          clientDecision: input.clientDecision,
          clientDecidedByUserId: input.clientDecidedByUserId,
          clientDecidedAt: input.clientDecidedAt,
          clientComment: input.clientComment,
          updatedAt: new Date(),
        })
        .where(and(...conditions))
        .returning();
      return row ? mapPlanRow(row) : null;
    },

    async listPlannerQueue(organisationIds, query, tx?: TransactionContext) {
      if (organisationIds.length === 0) return { items: [], total: 0 };
      const executor = resolveExecutor(db, tx);
      const orgIds = [...organisationIds];
      const offset = (query.page - 1) * query.limit;
      const whereCondition = and(
        inArray(campaigns.organisationId, orgIds),
        eq(campaigns.stage, 'plan'),
        sql`EXISTS (SELECT 1 FROM ${briefs} WHERE ${briefs.campaignId} = ${campaigns.id} AND ${briefs.status} = 'approved')`,
        query.waitingForStaff
          ? sql`NOT EXISTS (SELECT 1 FROM ${budgetPlans} WHERE ${budgetPlans.campaignId} = ${campaigns.id} AND ${budgetPlans.status} = 'client_review')`
          : undefined,
      );

      const [totalRows, campaignRows] = await Promise.all([
        executor.select({ total: count() }).from(campaigns).where(whereCondition),
        executor
          .select({
            campaignId: campaigns.id,
            campaignNumber: campaigns.number,
            campaignName: campaigns.name,
            campaignStage: campaigns.stage,
            campaignStartedAt: campaigns.startedAt,
            organisationId: organisations.id,
            organisationName: organisations.name,
          })
          .from(campaigns)
          .innerJoin(organisations, eq(organisations.id, campaigns.organisationId))
          .where(whereCondition)
          .orderBy(asc(campaigns.startedAt), asc(campaigns.createdAt), asc(campaigns.id))
          .limit(query.limit)
          .offset(offset),
      ]);

      const total = Number(totalRows[0]?.total ?? 0);
      if (campaignRows.length === 0) return { items: [], total };

      const campaignIds = campaignRows.map((row) => row.campaignId);
      const [approvedBriefRows, planRows] = await Promise.all([
        executor
          .select({
            id: briefs.id,
            campaignId: briefs.campaignId,
            version: briefs.version,
            durationDays: briefs.durationDays,
            budget: briefs.budget,
          })
          .from(briefs)
          .where(
            and(
              inArray(briefs.organisationId, orgIds),
              inArray(briefs.campaignId, campaignIds),
              eq(briefs.status, 'approved'),
            ),
          )
          .orderBy(desc(briefs.version)),
        executor
          .select()
          .from(budgetPlans)
          .where(
            and(
              inArray(budgetPlans.organisationId, orgIds),
              inArray(budgetPlans.campaignId, campaignIds),
            ),
          )
          .orderBy(desc(budgetPlans.version)),
      ]);

      const briefMap = firstPerCampaign(
        approvedBriefRows,
        ({ id, version, durationDays, budget }) => ({
          id,
          version,
          durationDays,
          budget,
        }),
      );
      const planMap = firstPerCampaign(planRows, mapPlanRow);

      const items: PlannerQueueRowRecord[] = [];
      for (const row of campaignRows) {
        const brief = briefMap.get(row.campaignId);
        if (!brief) continue;
        items.push({
          organisation: { id: row.organisationId, name: row.organisationName },
          campaign: {
            id: row.campaignId,
            number: row.campaignNumber,
            name: row.campaignName,
            stage: row.campaignStage as RunStage,
            startedAt: row.campaignStartedAt,
          },
          brief,
          plan: planMap.get(row.campaignId) ?? null,
        });
      }
      return { items, total };
    },

    async hasApprovedForCampaign(scope, campaignId, tx?: TransactionContext) {
      const rows = await resolveExecutor(db, tx)
        .select({ id: budgetPlans.id })
        .from(budgetPlans)
        .where(
          and(
            eq(budgetPlans.organisationId, scope.organisationId),
            eq(budgetPlans.campaignId, campaignId),
            eq(budgetPlans.status, 'approved'),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async findLatestApprovedByCampaign(scope, campaignId, tx?: TransactionContext) {
      const [row] = await resolveExecutor(db, tx)
        .select()
        .from(budgetPlans)
        .where(
          and(
            eq(budgetPlans.organisationId, scope.organisationId),
            eq(budgetPlans.campaignId, campaignId),
            eq(budgetPlans.status, 'approved'),
          ),
        )
        .orderBy(desc(budgetPlans.version))
        .limit(1);
      return row ? mapPlanRow(row) : null;
    },
  };
}
