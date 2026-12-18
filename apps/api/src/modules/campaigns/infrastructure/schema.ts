import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '../../authn/infrastructure/schema.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    number: integer('number').notNull(),
    name: text('name').notNull(),
    stage: text('stage').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_campaigns_organisation_number').on(table.organisationId, table.number),
    index('idx_campaigns_organisation_id').on(table.organisationId),
    index('idx_campaigns_created_by_user_id').on(table.createdByUserId),
    check('chk_campaigns_number_positive', sql`${table.number} > 0`),
    check(
      'chk_campaigns_stage',
      sql`${table.stage} IN ('intake', 'brief', 'plan', 'creatives', 'publishing', 'live', 'results')`,
    ),
  ],
);

export const campaignsSchema = {
  campaigns,
};
