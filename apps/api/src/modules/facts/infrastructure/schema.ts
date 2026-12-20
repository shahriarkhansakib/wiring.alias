import { sql } from 'drizzle-orm';
import {
  check,
  index,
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

export const clientFacts = pgTable(
  'client_facts',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('uq_client_facts_organisation_id').on(table.organisationId)],
);

export const knowledgeFacts = pgTable(
  'knowledge_facts',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id').references(() => campaigns.id, { onDelete: 'restrict' }),
    statement: text('statement').notNull(),
    source: text('source').notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => user.id, { onDelete: 'restrict' }),
    learnedAt: timestamp('learned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_knowledge_facts_organisation_id').on(table.organisationId),
    index('idx_knowledge_facts_campaign_id').on(table.campaignId),
    index('idx_knowledge_facts_organisation_learned_at').on(
      table.organisationId,
      table.learnedAt.desc(),
    ),
    check('chk_knowledge_facts_statement_non_blank', sql`length(btrim(${table.statement})) > 0`),
    check('chk_knowledge_facts_source', sql`${table.source} IN ('chat', 'brief', 'campaign')`),
  ],
);

export const factsSchema = {
  clientFacts,
  knowledgeFacts,
};
