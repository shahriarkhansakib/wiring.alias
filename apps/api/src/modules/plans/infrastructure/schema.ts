import type { Placement } from '@alias/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '../../authn/infrastructure/schema.js';
import { campaigns } from '../../campaigns/infrastructure/schema.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';

export interface StoredPlanAllocation {
  placement: Placement;
  amount: number;
}

/**
 * Immutable budget plan version rows scoped to one campaign within one organisation.
 * Each revision (`changes_requested`) closes the active version and creates `version + 1`.
 */
export const budgetPlans = pgTable(
  'budget_plans',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    status: text('status').notNull(),
    totalPoisha: integer('total_poisha').notNull(),
    durationDays: integer('duration_days').notNull(),
    expectedMessagesLow: integer('expected_messages_low').notNull(),
    expectedMessagesHigh: integer('expected_messages_high').notNull(),
    allocations: jsonb('allocations').$type<StoredPlanAllocation[]>().notNull(),
    researchPoints: jsonb('research_points').$type<string[]>().notNull(),
    competitorNotes: jsonb('competitor_notes')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    assumptions: jsonb('assumptions').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdByUserId: uuid('created_by_user_id').references(() => user.id, {
      onDelete: 'restrict',
    }),
    staffApprovedByUserId: uuid('staff_approved_by_user_id').references(() => user.id, {
      onDelete: 'restrict',
    }),
    staffApprovedAt: timestamp('staff_approved_at', { withTimezone: true }),
    clientDecision: text('client_decision'),
    clientDecidedByUserId: uuid('client_decided_by_user_id').references(() => user.id, {
      onDelete: 'restrict',
    }),
    clientDecidedAt: timestamp('client_decided_at', { withTimezone: true }),
    clientComment: text('client_comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_budget_plans_campaign_version').on(table.campaignId, table.version),
    index('idx_budget_plans_organisation_id').on(table.organisationId),
    index('idx_budget_plans_campaign_id').on(table.campaignId),
    index('idx_budget_plans_org_status').on(table.organisationId, table.status),
    check('chk_budget_plans_version_positive', sql`${table.version} > 0`),
    check(
      'chk_budget_plans_status',
      sql`${table.status} IN ('draft', 'staff_review', 'client_review', 'changes_requested', 'approved')`,
    ),
    check('chk_budget_plans_total_poisha_non_negative', sql`${table.totalPoisha} >= 0`),
    check('chk_budget_plans_duration_positive', sql`${table.durationDays} > 0`),
    check(
      'chk_budget_plans_expected_messages_range',
      sql`${table.expectedMessagesLow} >= 0 AND ${table.expectedMessagesHigh} >= ${table.expectedMessagesLow}`,
    ),
    check(
      'chk_budget_plans_allocations_non_empty',
      sql`jsonb_typeof(${table.allocations}) = 'array' AND jsonb_array_length(${table.allocations}) > 0`,
    ),
    check(
      'chk_budget_plans_research_points_non_empty',
      sql`jsonb_typeof(${table.researchPoints}) = 'array' AND jsonb_array_length(${table.researchPoints}) > 0`,
    ),
    check(
      'chk_budget_plans_competitor_notes_array',
      sql`jsonb_typeof(${table.competitorNotes}) = 'array'`,
    ),
    check('chk_budget_plans_assumptions_array', sql`jsonb_typeof(${table.assumptions}) = 'array'`),
    check(
      'chk_budget_plans_staff_approval_fields',
      sql`(${table.staffApprovedByUserId} IS NULL) = (${table.staffApprovedAt} IS NULL)`,
    ),
    check(
      'chk_budget_plans_client_decision',
      sql`${table.clientDecision} IS NULL OR ${table.clientDecision} IN ('approved', 'changes_requested')`,
    ),
    check(
      'chk_budget_plans_client_decision_fields',
      sql`(${table.clientDecision} IS NULL AND ${table.clientDecidedByUserId} IS NULL AND ${table.clientDecidedAt} IS NULL AND ${table.clientComment} IS NULL) OR (${table.clientDecision} = 'approved' AND ${table.clientDecidedByUserId} IS NOT NULL AND ${table.clientDecidedAt} IS NOT NULL AND ${table.clientComment} IS NULL) OR (${table.clientDecision} = 'changes_requested' AND ${table.clientDecidedByUserId} IS NOT NULL AND ${table.clientDecidedAt} IS NOT NULL AND ${table.clientComment} IS NOT NULL AND length(btrim(${table.clientComment})) > 0)`,
    ),
  ],
);

export const plansSchema = {
  budgetPlans,
};
