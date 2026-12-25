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
import { creativeSets } from '../../creatives/infrastructure/schema.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';

export interface StoredTimelinePoint {
  date: string;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
}

/** Simulated Meta ad account connection per client organisation. */
export const metaConnections = pgTable(
  'meta_connections',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    status: text('status').notNull(),
    adAccountName: text('ad_account_name'),
    adAccountId: text('ad_account_id'),
    pageName: text('page_name'),
    connectedByUserId: uuid('connected_by_user_id').references(() => user.id, {
      onDelete: 'restrict',
    }),
    connectedAt: timestamp('connected_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_meta_connections_organisation_id').on(table.organisationId),
    index('idx_meta_connections_organisation_id').on(table.organisationId),
    check('chk_meta_connections_status', sql`${table.status} IN ('not_connected', 'connected')`),
    check(
      'chk_meta_connections_connected_fields',
      sql`(${table.status} = 'connected' AND ${table.adAccountName} IS NOT NULL AND ${table.adAccountId} IS NOT NULL AND ${table.pageName} IS NOT NULL AND ${table.connectedByUserId} IS NOT NULL AND ${table.connectedAt} IS NOT NULL) OR (${table.status} = 'not_connected' AND ${table.adAccountName} IS NULL AND ${table.adAccountId} IS NULL AND ${table.pageName} IS NULL AND ${table.connectedByUserId} IS NULL AND ${table.connectedAt} IS NULL)`,
    ),
  ],
);

/** Campaign published to the client's (simulated) Meta ad account. */
export const publishedCampaigns = pgTable(
  'published_campaigns',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    creativeSetId: uuid('creative_set_id')
      .notNull()
      .references(() => creativeSets.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    status: text('status').notNull(),
    budgetPoisha: integer('budget_poisha').notNull(),
    publishedByUserId: uuid('published_by_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_published_campaigns_campaign_id').on(table.campaignId),
    index('idx_published_campaigns_organisation_id').on(table.organisationId),
    index('idx_published_campaigns_creative_set_id').on(table.creativeSetId),
    index('idx_published_campaigns_status').on(table.status),
    check('chk_published_campaigns_status', sql`${table.status} IN ('live', 'paused', 'ended')`),
    check('chk_published_campaigns_budget_non_negative', sql`${table.budgetPoisha} >= 0`),
  ],
);

/** Simulated Meta posts (Facebook/Instagram image + copy) for a campaign. */
export const publishedPosts = pgTable(
  'published_posts',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    platform: text('platform').notNull(),
    content: text('content').notNull(),
    imageUrl: text('image_url'),
    status: text('status').notNull(),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_published_posts_organisation_id').on(table.organisationId),
    index('idx_published_posts_campaign_id').on(table.campaignId),
    index('idx_published_posts_platform_status').on(table.platform, table.status),
    check('chk_published_posts_platform', sql`${table.platform} IN ('facebook', 'instagram')`),
    check(
      'chk_published_posts_content_length',
      sql`char_length(${table.content}) >= 1 AND char_length(${table.content}) <= 2200`,
    ),
    check(
      'chk_published_posts_image_url',
      sql`${table.imageUrl} IS NULL OR ${table.imageUrl} LIKE '/demo/%' OR ${table.imageUrl} LIKE 'https://%'`,
    ),
    check(
      'chk_published_posts_status',
      sql`${table.status} IN ('scheduled', 'published', 'failed')`,
    ),
  ],
);

/** Period metrics snapshot for a campaign. CTR/CPC are derived on read. */
export const campaignMetricsSnapshots = pgTable(
  'campaign_metrics_snapshots',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    periodFrom: timestamp('period_from', { withTimezone: true }).notNull(),
    periodTo: timestamp('period_to', { withTimezone: true }).notNull(),
    spendPoisha: integer('spend_poisha').notNull(),
    impressions: integer('impressions').notNull(),
    clicks: integer('clicks').notNull(),
    messages: integer('messages').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_campaign_metrics_campaign_period').on(
      table.campaignId,
      table.periodFrom,
      table.periodTo,
    ),
    index('idx_campaign_metrics_organisation_id').on(table.organisationId),
    index('idx_campaign_metrics_campaign_id_period').on(table.campaignId, table.periodTo),
    check('chk_campaign_metrics_spend_non_negative', sql`${table.spendPoisha} >= 0`),
    check('chk_campaign_metrics_impressions_non_negative', sql`${table.impressions} >= 0`),
    check('chk_campaign_metrics_clicks_non_negative', sql`${table.clicks} >= 0`),
    check('chk_campaign_metrics_messages_non_negative', sql`${table.messages} >= 0`),
    check(
      'chk_campaign_metrics_clicks_lte_impressions',
      sql`${table.clicks} <= ${table.impressions}`,
    ),
    check('chk_campaign_metrics_period_order', sql`${table.periodFrom} <= ${table.periodTo}`),
  ],
);

/** Normalized analytics per post. Platform is joined from published_posts. */
export const postAnalytics = pgTable(
  'post_analytics',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => publishedPosts.id, { onDelete: 'restrict' }),
    impressions: integer('impressions').notNull(),
    reach: integer('reach').notNull(),
    likes: integer('likes').notNull(),
    comments: integer('comments').notNull(),
    shares: integer('shares').notNull(),
    clicks: integer('clicks').notNull(),
    timeline: jsonb('timeline').$type<StoredTimelinePoint[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_post_analytics_post_id').on(table.postId),
    index('idx_post_analytics_organisation_id').on(table.organisationId),
    check('chk_post_analytics_impressions_non_negative', sql`${table.impressions} >= 0`),
    check('chk_post_analytics_reach_non_negative', sql`${table.reach} >= 0`),
    check('chk_post_analytics_likes_non_negative', sql`${table.likes} >= 0`),
    check('chk_post_analytics_comments_non_negative', sql`${table.comments} >= 0`),
    check('chk_post_analytics_shares_non_negative', sql`${table.shares} >= 0`),
    check('chk_post_analytics_clicks_non_negative', sql`${table.clicks} >= 0`),
  ],
);

/**
 * Not read or written since issue #195: the summary is built from the saved numbers
 * (`buildResultsSummary`). Kept only because dropping a table needs a migration.
 */
export const campaignInsights = pgTable(
  'campaign_insights',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    summary: text('summary').notNull(),
    findings: jsonb('findings').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    recommendations: jsonb('recommendations').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_campaign_insights_organisation_id').on(table.organisationId),
    index('idx_campaign_insights_campaign_id').on(table.campaignId),
  ],
);

export const publishingSchema = {
  metaConnections,
  publishedCampaigns,
  publishedPosts,
  campaignMetricsSnapshots,
  postAnalytics,
  campaignInsights,
};
