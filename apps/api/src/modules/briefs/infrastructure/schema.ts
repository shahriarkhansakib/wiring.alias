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

export const briefs = pgTable(
  'briefs',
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
    businessName: text('business_name').notNull(),
    offer: text('offer').notNull(),
    goal: text('goal').notNull(),
    audienceAreas: jsonb('audience_areas').$type<string[]>().notNull(),
    audienceAgeMin: integer('audience_age_min').notNull(),
    audienceAgeMax: integer('audience_age_max').notNull(),
    audienceInterests: jsonb('audience_interests')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    budget: integer('budget').notNull(),
    durationDays: integer('duration_days').notNull(),
    keyMessage: text('key_message').notNull(),
    tone: text('tone').notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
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
    uniqueIndex('uq_briefs_campaign_version').on(table.campaignId, table.version),
    index('idx_briefs_organisation_id').on(table.organisationId),
    index('idx_briefs_status').on(table.status),
    check('chk_briefs_version_positive', sql`${table.version} > 0`),
    check(
      'chk_briefs_status',
      sql`${table.status} IN ('draft', 'staff_review', 'client_review', 'changes_requested', 'approved')`,
    ),
    check(
      'chk_briefs_audience_age_min',
      sql`${table.audienceAgeMin} >= 13 AND ${table.audienceAgeMin} <= 65`,
    ),
    check(
      'chk_briefs_audience_age_max',
      sql`${table.audienceAgeMax} >= 13 AND ${table.audienceAgeMax} <= 65`,
    ),
    check('chk_briefs_audience_age_range', sql`${table.audienceAgeMin} <= ${table.audienceAgeMax}`),
    check('chk_briefs_budget_non_negative', sql`${table.budget} >= 0`),
    check('chk_briefs_duration_days_positive', sql`${table.durationDays} > 0`),
    check(
      'chk_briefs_client_decision',
      sql`${table.clientDecision} IS NULL OR ${table.clientDecision} IN ('approved', 'changes_requested')`,
    ),
    check(
      'chk_briefs_client_comment_required',
      sql`${table.clientDecision} IS NULL OR ${table.clientDecision} <> 'changes_requested' OR (${table.clientComment} IS NOT NULL AND length(btrim(${table.clientComment})) > 0)`,
    ),
  ],
);

export const briefsSchema = {
  briefs,
};
