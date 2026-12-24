import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { campaigns } from '../../campaigns/infrastructure/schema.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';

export const creativeSets = pgTable(
  'creative_sets',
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
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_creative_sets_campaign_version').on(table.campaignId, table.version),
    index('idx_creative_sets_organisation_id').on(table.organisationId),
    index('idx_creative_sets_campaign_id').on(table.campaignId),
    check('chk_creative_sets_version_positive', sql`${table.version} > 0`),
    check(
      'chk_creative_sets_status',
      sql`${table.status} IN ('staff_review', 'client_review', 'changes_requested', 'approved')`,
    ),
  ],
);

export const creatives = pgTable(
  'creatives',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    creativeSetId: uuid('creative_set_id')
      .notNull()
      .references(() => creativeSets.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    placement: text('placement').notNull(),
    imageSrc: text('image_src').notNull(),
    imageAlt: text('image_alt').notNull(),
    primaryText: text('primary_text').notNull(),
    headline: text('headline').notNull(),
    callToAction: text('call_to_action').notNull(),
    textAlign: text('text_align').notNull().default('left'),
    scrim: boolean('scrim').notNull().default(false),
    variantIndex: integer('variant_index').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_creatives_set_position').on(table.creativeSetId, table.position),
    index('idx_creatives_organisation_id').on(table.organisationId),
    index('idx_creatives_creative_set_id').on(table.creativeSetId),
    check('chk_creatives_position_non_negative', sql`${table.position} >= 0`),
    check('chk_creatives_variant_index_non_negative', sql`${table.variantIndex} >= 0`),
    check('chk_creatives_placement', sql`${table.placement} IN ('feed', 'story')`),
    check(
      'chk_creatives_cta',
      sql`${table.callToAction} IN ('send_message', 'order_now', 'learn_more')`,
    ),
    check('chk_creatives_text_align', sql`${table.textAlign} IN ('left', 'center', 'right')`),
    check(
      'chk_creatives_image_src',
      sql`${table.imageSrc} LIKE '/demo/%' OR ${table.imageSrc} LIKE 'https://%' OR ${table.imageSrc} LIKE '/api/v1/organisations/%/media/%'`,
    ),
  ],
);

export const creativeSetApprovals = pgTable(
  'creative_set_approvals',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    creativeSetId: uuid('creative_set_id')
      .notNull()
      .references(() => creativeSets.id, { onDelete: 'restrict' }),
    side: text('side').notNull(),
    decision: text('decision').notNull(),
    decidedById: uuid('decided_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_set_approvals_organisation_id').on(table.organisationId),
    index('idx_creative_set_approvals_set_id').on(table.creativeSetId),
    index('idx_creative_set_approvals_decided_by_id').on(table.decidedById),
    check('chk_creative_set_approvals_side', sql`${table.side} IN ('staff', 'client')`),
    check(
      'chk_creative_set_approvals_decision',
      sql`${table.decision} IN ('internal_approved', 'approved', 'changes_requested')`,
    ),
    check(
      'chk_creative_set_approvals_comment_required',
      sql`${table.decision} <> 'changes_requested' OR (${table.comment} IS NOT NULL AND length(btrim(${table.comment})) > 0)`,
    ),
  ],
);

export const creativeBoardAssets = pgTable(
  'creative_board_assets',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    kind: text('kind').notNull(),
    label: text('label').notNull(),
    imageSrc: text('image_src').notNull(),
    tag: text('tag').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_board_assets_org_kind_pos').on(
      table.organisationId,
      table.kind,
      table.position,
    ),
    check('chk_creative_board_assets_kind', sql`${table.kind} IN ('product', 'background')`),
    check(
      'chk_creative_board_assets_tag',
      sql`${table.tag} IN ('taken_from_brief', 'added_by_us', 'created_by_agents')`,
    ),
    check('chk_creative_board_assets_pos_non_negative', sql`${table.position} >= 0`),
    check(
      'chk_creative_board_assets_image_src',
      sql`${table.imageSrc} LIKE '/demo/%' OR ${table.imageSrc} LIKE 'https://%' OR ${table.imageSrc} LIKE '/api/v1/organisations/%/media/%'`,
    ),
  ],
);

export const creativeBoardIdeas = pgTable(
  'creative_board_ideas',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    productAssetId: uuid('product_asset_id')
      .notNull()
      .references(() => creativeBoardAssets.id, { onDelete: 'restrict' }),
    backgroundAssetId: uuid('background_asset_id')
      .notNull()
      .references(() => creativeBoardAssets.id, { onDelete: 'restrict' }),
    description: text('description').notNull().default(''),
    position: integer('position').notNull(),
    isSelectedFinal: boolean('is_selected_final').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_board_ideas_org_pos').on(table.organisationId, table.position),
    uniqueIndex('uq_creative_board_ideas_selected_final')
      .on(table.organisationId)
      .where(sql`${table.isSelectedFinal} = true`),
    check('chk_creative_board_ideas_pos_non_negative', sql`${table.position} >= 0`),
  ],
);

export const creativeBoardFolders = pgTable(
  'creative_board_folders',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_board_folders_org_pos').on(table.organisationId, table.position),
    check('chk_creative_board_folders_pos_non_negative', sql`${table.position} >= 0`),
  ],
);

export const creativeBoardFolderAssets = pgTable(
  'creative_board_folder_assets',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    folderId: uuid('folder_id')
      .notNull()
      .references(() => creativeBoardFolders.id, { onDelete: 'restrict' }),
    kind: text('kind').notNull(),
    label: text('label').notNull(),
    imageSrc: text('image_src').notNull(),
    tag: text('tag').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_board_folder_assets_org_folder_kind_pos').on(
      table.organisationId,
      table.folderId,
      table.kind,
      table.position,
    ),
    check('chk_creative_board_folder_assets_kind', sql`${table.kind} IN ('product', 'background')`),
    check(
      'chk_creative_board_folder_assets_tag',
      sql`${table.tag} IN ('taken_from_brief', 'added_by_us', 'created_by_agents')`,
    ),
    check('chk_creative_board_folder_assets_pos_non_negative', sql`${table.position} >= 0`),
    check(
      'chk_creative_board_folder_assets_image_src',
      sql`${table.imageSrc} LIKE '/demo/%' OR ${table.imageSrc} LIKE 'https://%' OR ${table.imageSrc} LIKE '/api/v1/organisations/%/media/%'`,
    ),
  ],
);

export const creativeBoardFolderTextFiles = pgTable(
  'creative_board_folder_text_files',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    folderId: uuid('folder_id')
      .notNull()
      .references(() => creativeBoardFolders.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    content: text('content').notNull().default(''),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_board_folder_text_files_org_folder_pos').on(
      table.organisationId,
      table.folderId,
      table.position,
    ),
    check('chk_creative_board_folder_text_files_pos_non_negative', sql`${table.position} >= 0`),
  ],
);

export const creativeMedia = pgTable(
  'creative_media',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    storageKey: text('storage_key').notNull().unique(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_creative_media_org_created').on(table.organisationId, table.createdAt),
    index('idx_creative_media_uploaded_by').on(table.uploadedByUserId),
    check(
      'chk_creative_media_content_type',
      sql`${table.contentType} IN ('image/jpeg', 'image/png', 'image/webp')`,
    ),
    check(
      'chk_creative_media_size_bytes',
      sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 4194304`,
    ),
  ],
);

export const creativesSchema = {
  creativeSets,
  creatives,
  creativeSetApprovals,
  creativeBoardAssets,
  creativeBoardIdeas,
  creativeBoardFolders,
  creativeBoardFolderAssets,
  creativeBoardFolderTextFiles,
  creativeMedia,
};
