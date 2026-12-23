import type { ApprovalStatus } from '@alias/contracts';
import { and, asc, desc, eq, inArray, max } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { NotFoundError } from '../../../shared/errors.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import { campaigns } from '../../campaigns/infrastructure/schema.js';
import type { BriefRepositoryPort } from '../domain/ports.js';
import {
  type BriefClientDecision,
  type BriefReadOptions,
  type BriefRecord,
  type BriefVisibility,
  CLIENT_VISIBLE_BRIEF_STATUSES,
  type CreateBriefVersionInput,
  type RecordClientDecisionInput,
  type RecordStaffApprovalInput,
} from '../domain/types.js';
import { briefs } from './schema.js';

function mapBriefRow(row: typeof briefs.$inferSelect): BriefRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    campaignId: row.campaignId,
    version: row.version,
    status: row.status as ApprovalStatus,
    businessName: row.businessName,
    offer: row.offer,
    goal: row.goal,
    audienceAreas: [...row.audienceAreas],
    audienceAgeMin: row.audienceAgeMin,
    audienceAgeMax: row.audienceAgeMax,
    audienceInterests: [...row.audienceInterests],
    budget: row.budget,
    durationDays: row.durationDays,
    keyMessage: row.keyMessage,
    tone: row.tone,
    createdByUserId: row.createdByUserId,
    staffApprovedByUserId: row.staffApprovedByUserId,
    staffApprovedAt: row.staffApprovedAt,
    clientDecision: row.clientDecision as BriefClientDecision | null,
    clientDecidedByUserId: row.clientDecidedByUserId,
    clientDecidedAt: row.clientDecidedAt,
    clientComment: row.clientComment,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function visibilityCondition(visibility?: BriefVisibility) {
  if (visibility === 'client_visible') {
    return inArray(briefs.status, [...CLIENT_VISIBLE_BRIEF_STATUSES]);
  }
  return undefined;
}

export function createDrizzleBriefRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): BriefRepositoryPort {
  return {
    async createNextVersion(
      scope: OrganisationScope,
      input: CreateBriefVersionInput,
      tx?: TransactionContext,
    ): Promise<BriefRecord> {
      const executor = resolveExecutor(db, tx);

      // Lock the parent campaign row inside the transaction so concurrent brief version creation
      // for the same campaign assigns gap-free sequential versions without unique collisions.
      const campaignRows = await executor
        .select({ id: campaigns.id })
        .from(campaigns)
        .where(
          and(
            eq(campaigns.organisationId, scope.organisationId),
            eq(campaigns.id, input.campaignId),
          ),
        )
        .for('update');
      if (!campaignRows[0]) {
        throw new NotFoundError('Campaign not found');
      }

      const maxRows = await executor
        .select({ maxVersion: max(briefs.version) })
        .from(briefs)
        .where(
          and(
            eq(briefs.organisationId, scope.organisationId),
            eq(briefs.campaignId, input.campaignId),
          ),
        );

      const nextVersion = Number(maxRows[0]?.maxVersion ?? 0) + 1;

      const rows = await executor
        .insert(briefs)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          campaignId: input.campaignId,
          version: nextVersion,
          status: input.status,
          businessName: input.businessName,
          offer: input.offer,
          goal: input.goal,
          audienceAreas: [...input.audienceAreas],
          audienceAgeMin: input.audienceAgeMin,
          audienceAgeMax: input.audienceAgeMax,
          audienceInterests: [...input.audienceInterests],
          budget: input.budget,
          durationDays: input.durationDays,
          keyMessage: input.keyMessage,
          tone: input.tone,
          createdByUserId: input.createdByUserId ?? null,
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert brief');
      }
      return mapBriefRow(row);
    },

    async listByCampaign(
      scope: OrganisationScope,
      campaignId: string,
      options?: BriefReadOptions,
      tx?: TransactionContext,
    ): Promise<BriefRecord[]> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(briefs.organisationId, scope.organisationId),
        eq(briefs.campaignId, campaignId),
      ];
      const vis = visibilityCondition(options?.visibility);
      if (vis) {
        conditions.push(vis);
      }

      const rows = await executor
        .select()
        .from(briefs)
        .where(and(...conditions))
        .orderBy(asc(briefs.version));
      return rows.map(mapBriefRow);
    },

    async findLatestByCampaign(
      scope: OrganisationScope,
      campaignId: string,
      options?: BriefReadOptions,
      tx?: TransactionContext,
    ): Promise<BriefRecord | null> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(briefs.organisationId, scope.organisationId),
        eq(briefs.campaignId, campaignId),
      ];
      const vis = visibilityCondition(options?.visibility);
      if (vis) {
        conditions.push(vis);
      }

      const rows = await executor
        .select()
        .from(briefs)
        .where(and(...conditions))
        .orderBy(desc(briefs.version))
        .limit(1);
      const row = rows[0];
      return row ? mapBriefRow(row) : null;
    },

    async findById(
      scope: OrganisationScope,
      briefId: string,
      options?: BriefReadOptions,
      tx?: TransactionContext,
    ): Promise<BriefRecord | null> {
      const executor = resolveExecutor(db, tx);
      const conditions = [eq(briefs.organisationId, scope.organisationId), eq(briefs.id, briefId)];
      const vis = visibilityCondition(options?.visibility);
      if (vis) {
        conditions.push(vis);
      }

      const rows = await executor
        .select()
        .from(briefs)
        .where(and(...conditions))
        .limit(1);
      const row = rows[0];
      return row ? mapBriefRow(row) : null;
    },

    async findByIdForUpdate(
      scope: OrganisationScope,
      briefId: string,
      tx: TransactionContext,
    ): Promise<BriefRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(briefs)
        .where(and(eq(briefs.organisationId, scope.organisationId), eq(briefs.id, briefId)))
        .for('update')
        .limit(1);
      const row = rows[0];
      return row ? mapBriefRow(row) : null;
    },

    async recordStaffApproval(
      scope: OrganisationScope,
      input: RecordStaffApprovalInput,
      tx?: TransactionContext,
    ): Promise<BriefRecord | null> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(briefs.organisationId, scope.organisationId),
        eq(briefs.id, input.briefId),
      ];
      if (input.expectedCurrentStatus) {
        conditions.push(eq(briefs.status, input.expectedCurrentStatus));
      }

      const rows = await executor
        .update(briefs)
        .set({
          status: input.nextStatus,
          staffApprovedByUserId: input.staffApprovedByUserId,
          staffApprovedAt: input.staffApprovedAt,
          updatedAt: new Date(),
        })
        .where(and(...conditions))
        .returning();
      const row = rows[0];
      return row ? mapBriefRow(row) : null;
    },

    async recordClientDecision(
      scope: OrganisationScope,
      input: RecordClientDecisionInput,
      tx?: TransactionContext,
    ): Promise<BriefRecord | null> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(briefs.organisationId, scope.organisationId),
        eq(briefs.id, input.briefId),
      ];
      if (input.expectedCurrentStatus) {
        conditions.push(eq(briefs.status, input.expectedCurrentStatus));
      }

      const rows = await executor
        .update(briefs)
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
      const row = rows[0];
      return row ? mapBriefRow(row) : null;
    },
  };
}
