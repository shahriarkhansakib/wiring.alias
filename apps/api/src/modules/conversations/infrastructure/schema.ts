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
import { organisations } from '../../tenancy/infrastructure/schema.js';

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    channel: text('channel').notNull(),
    state: text('state').notNull(),
    handlerUserId: uuid('handler_user_id').references(() => user.id, { onDelete: 'restrict' }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_conversations_organisation_channel').on(table.organisationId, table.channel),
    index('idx_conversations_organisation_id').on(table.organisationId),
    index('idx_conversations_handler_user_id').on(table.handlerUserId),
    index('idx_conversations_last_message_id').on(table.lastMessageAt.desc(), table.id.desc()),
    index('idx_conversations_channel_state').on(table.channel, table.state),
    check(
      'chk_conversations_channel',
      sql`${table.channel} IN ('website', 'whatsapp', 'messenger', 'instagram')`,
    ),
    check('chk_conversations_state', sql`${table.state} IN ('ai_handling', 'staff_handling')`),
    check(
      'chk_conversations_staff_handler',
      sql`(${table.state} = 'staff_handling') = (${table.handlerUserId} IS NOT NULL)`,
    ),
  ],
);

export const conversationReads = pgTable(
  'conversation_reads',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'restrict' }),
    staffUserId: uuid('staff_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_conversation_reads_conversation_staff').on(
      table.conversationId,
      table.staffUserId,
    ),
    index('idx_conversation_reads_organisation_id').on(table.organisationId),
    index('idx_conversation_reads_staff_user_id').on(table.staffUserId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'restrict' }),
    author: text('author').notNull(),
    staffUserId: uuid('staff_user_id').references(() => user.id, { onDelete: 'restrict' }),
    text: text('text').notNull(),
    quickReplies: jsonb('quick_replies').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_messages_organisation_id').on(table.organisationId),
    index('idx_messages_conversation_sent_id').on(table.conversationId, table.sentAt, table.id),
    index('idx_messages_staff_user_id').on(table.staffUserId),
    check('chk_messages_author', sql`${table.author} IN ('client', 'ai', 'staff', 'system')`),
    check(
      'chk_messages_staff_author',
      sql`(${table.author} = 'staff') = (${table.staffUserId} IS NOT NULL)`,
    ),
    check('chk_messages_text_non_blank', sql`length(btrim(${table.text})) > 0`),
  ],
);

export const conversationsSchema = {
  conversations,
  conversationReads,
  messages,
};
