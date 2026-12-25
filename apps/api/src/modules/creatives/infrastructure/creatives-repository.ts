import type {
  ApprovalSide,
  ApprovalStatus,
  BoardAssetKind,
  BoardAssetTag,
  CallToAction,
  CreativeMediaContentType,
  CreativePlacement,
  CreativeSetDecision,
  CreativeTextAlign,
  FolderAssetInput,
  FolderTextFileInput,
} from '@alias/contracts';
import { and, asc, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import { campaigns } from '../../campaigns/infrastructure/schema.js';
import { budgetPlans } from '../../plans/infrastructure/schema.js';
import { organisations } from '../../tenancy/infrastructure/schema.js';
import type {
  CreativeBoardRepositoryPort,
  CreativeMediaRepositoryPort,
  CreativesRepositoryPort,
} from '../domain/ports.js';
import {
  type BoardAssetRecord,
  type BoardFolderRecord,
  type BoardFolderTextFileRecord,
  type BoardIdeaRecord,
  CLIENT_VISIBLE_CREATIVE_STATUSES,
  type CreativeBoardRecord,
  type CreativeMediaRecord,
  type CreativeQueueItemRecord,
  type CreativeRecord,
  type CreativeSetApprovalRecord,
  type CreativeSetRecord,
  type CreativeTemplate,
} from '../domain/types.js';
import {
  creativeBoardAssets,
  creativeBoardFolderAssets,
  creativeBoardFolders,
  creativeBoardFolderTextFiles,
  creativeBoardIdeas,
  creativeMedia,
  creativeSetApprovals,
  creativeSets,
  creatives,
} from './schema.js';

function mapCreativeRow(row: typeof creatives.$inferSelect): CreativeRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    creativeSetId: row.creativeSetId,
    position: row.position,
    placement: row.placement as CreativePlacement,
    imageSrc: row.imageSrc,
    imageAlt: row.imageAlt,
    primaryText: row.primaryText,
    headline: row.headline,
    callToAction: row.callToAction as CallToAction,
    textAlign: row.textAlign as CreativeTextAlign,
    scrim: row.scrim,
    variantIndex: row.variantIndex,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapApprovalRow(row: typeof creativeSetApprovals.$inferSelect): CreativeSetApprovalRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    creativeSetId: row.creativeSetId,
    side: row.side as ApprovalSide,
    decision: row.decision as CreativeSetDecision,
    decidedById: row.decidedById,
    comment: row.comment,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapBoardAssetRow(row: typeof creativeBoardAssets.$inferSelect): BoardAssetRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    kind: row.kind as BoardAssetKind,
    label: row.label,
    imageSrc: row.imageSrc,
    tag: row.tag as BoardAssetTag,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapFolderAssetRow(row: typeof creativeBoardFolderAssets.$inferSelect): BoardAssetRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    kind: row.kind as BoardAssetKind,
    label: row.label,
    imageSrc: row.imageSrc,
    tag: row.tag as BoardAssetTag,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapFolderTextFileRow(
  row: typeof creativeBoardFolderTextFiles.$inferSelect,
): BoardFolderTextFileRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    folderId: row.folderId,
    name: row.name,
    content: row.content,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapBoardIdeaRow(row: typeof creativeBoardIdeas.$inferSelect): BoardIdeaRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    name: row.name,
    productAssetId: row.productAssetId,
    backgroundAssetId: row.backgroundAssetId,
    description: row.description,
    position: row.position,
    isSelectedFinal: row.isSelectedFinal,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createDrizzleCreativesRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): CreativesRepositoryPort {
  async function hydrateSets(
    scope: OrganisationScope,
    setRows: (typeof creativeSets.$inferSelect)[],
    tx?: TransactionContext,
  ): Promise<CreativeSetRecord[]> {
    if (setRows.length === 0) return [];
    const executor = resolveExecutor(db, tx);
    const setIds = setRows.map((row) => row.id);

    const [itemRows, approvalRows] = await Promise.all([
      executor
        .select()
        .from(creatives)
        .where(
          and(
            eq(creatives.organisationId, scope.organisationId),
            inArray(creatives.creativeSetId, setIds),
          ),
        )
        .orderBy(asc(creatives.position)),
      executor
        .select()
        .from(creativeSetApprovals)
        .where(
          and(
            eq(creativeSetApprovals.organisationId, scope.organisationId),
            inArray(creativeSetApprovals.creativeSetId, setIds),
          ),
        )
        .orderBy(asc(creativeSetApprovals.createdAt), asc(creativeSetApprovals.id)),
    ]);

    const itemsBySet = new Map<string, CreativeRecord[]>();
    for (const row of itemRows) {
      const list = itemsBySet.get(row.creativeSetId) ?? [];
      list.push(mapCreativeRow(row));
      itemsBySet.set(row.creativeSetId, list);
    }

    const approvalsBySet = new Map<string, CreativeSetApprovalRecord[]>();
    for (const row of approvalRows) {
      const list = approvalsBySet.get(row.creativeSetId) ?? [];
      list.push(mapApprovalRow(row));
      approvalsBySet.set(row.creativeSetId, list);
    }

    return setRows.map((row) => ({
      id: row.id,
      organisationId: row.organisationId,
      campaignId: row.campaignId,
      version: row.version,
      status: row.status as ApprovalStatus,
      approvals: approvalsBySet.get(row.id) ?? [],
      creatives: itemsBySet.get(row.id) ?? [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  return {
    async listSetsByCampaign(scope, campaignId, options, tx) {
      const executor = resolveExecutor(db, tx);
      const condition = options.clientVisibleOnly
        ? and(
            eq(creativeSets.organisationId, scope.organisationId),
            eq(creativeSets.campaignId, campaignId),
            inArray(creativeSets.status, [...CLIENT_VISIBLE_CREATIVE_STATUSES]),
          )
        : and(
            eq(creativeSets.organisationId, scope.organisationId),
            eq(creativeSets.campaignId, campaignId),
          );

      const rows = await executor
        .select()
        .from(creativeSets)
        .where(condition)
        .orderBy(asc(creativeSets.version));
      return hydrateSets(scope, rows, tx);
    },

    async findSetById(scope, campaignId, setId, tx) {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(creativeSets)
        .where(
          and(
            eq(creativeSets.organisationId, scope.organisationId),
            eq(creativeSets.campaignId, campaignId),
            eq(creativeSets.id, setId),
          ),
        )
        .limit(1);
      const hydrated = await hydrateSets(scope, rows, tx);
      return hydrated[0] ?? null;
    },

    async findSetByIdForUpdate(scope, campaignId, setId, tx) {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(creativeSets)
        .where(
          and(
            eq(creativeSets.organisationId, scope.organisationId),
            eq(creativeSets.campaignId, campaignId),
            eq(creativeSets.id, setId),
          ),
        )
        .for('update')
        .limit(1);
      const hydrated = await hydrateSets(scope, rows, tx);
      return hydrated[0] ?? null;
    },

    async createSetWithItems(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const setId = generateId();
      const now = new Date();

      const [setRow] = await executor
        .insert(creativeSets)
        .values({
          id: setId,
          organisationId: scope.organisationId,
          campaignId: input.campaignId,
          version: input.version,
          status: input.status,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!setRow) {
        throw new Error('Failed to insert creative set');
      }

      const itemValues = input.items.map((item: CreativeTemplate, position: number) => ({
        id: generateId(),
        organisationId: scope.organisationId,
        creativeSetId: setId,
        position,
        placement: item.placement,
        imageSrc: item.imageSrc,
        imageAlt: item.imageAlt,
        primaryText: item.primaryText,
        headline: item.headline,
        callToAction: item.callToAction,
        textAlign: item.textAlign,
        scrim: item.scrim,
        variantIndex: position,
        createdAt: now,
        updatedAt: now,
      }));

      const insertedItems = await executor.insert(creatives).values(itemValues).returning();
      return {
        id: setRow.id,
        organisationId: setRow.organisationId,
        campaignId: setRow.campaignId,
        version: setRow.version,
        status: setRow.status as ApprovalStatus,
        approvals: [],
        creatives: insertedItems.map(mapCreativeRow).sort((a, b) => a.position - b.position),
        createdAt: setRow.createdAt,
        updatedAt: setRow.updatedAt,
      };
    },

    async updateCreativeItem(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      const [updated] = await executor
        .update(creatives)
        .set({
          primaryText: input.primaryText,
          headline: input.headline,
          callToAction: input.callToAction,
          textAlign: input.textAlign,
          scrim: input.scrim,
          imageSrc: input.imageSrc,
          imageAlt: input.imageAlt,
          variantIndex: input.variantIndex,
          updatedAt: now,
        })
        .where(
          and(
            eq(creatives.organisationId, scope.organisationId),
            eq(creatives.creativeSetId, input.creativeSetId),
            eq(creatives.id, input.creativeId),
          ),
        )
        .returning();

      if (!updated) return null;
      await executor
        .update(creativeSets)
        .set({ updatedAt: now })
        .where(
          and(
            eq(creativeSets.organisationId, scope.organisationId),
            eq(creativeSets.id, input.creativeSetId),
          ),
        );
      return mapCreativeRow(updated);
    },

    async updateSetStatusAndRecordApproval(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const now = new Date();

      const [updatedSet] = await executor
        .update(creativeSets)
        .set({ status: input.status, updatedAt: now })
        .where(
          and(
            eq(creativeSets.organisationId, scope.organisationId),
            eq(creativeSets.id, input.creativeSetId),
          ),
        )
        .returning();
      if (!updatedSet) return null;

      await executor.insert(creativeSetApprovals).values({
        id: generateId(),
        organisationId: scope.organisationId,
        creativeSetId: input.creativeSetId,
        side: input.side,
        decision: input.decision,
        decidedById: input.decidedById,
        comment: input.comment,
        createdAt: now,
        updatedAt: now,
      });

      const hydrated = await hydrateSets(scope, [updatedSet], tx);
      return hydrated[0] ?? null;
    },

    async listCreativeQueue(organisationIds, query, tx) {
      if (organisationIds.length === 0) return { items: [], total: 0 };
      const executor = resolveExecutor(db, tx);
      const orgIds = [...organisationIds];
      const offset = (query.page - 1) * query.limit;

      const whereCondition = and(
        inArray(campaigns.organisationId, orgIds),
        eq(campaigns.stage, 'creatives'),
        sql`EXISTS (SELECT 1 FROM ${budgetPlans} WHERE ${budgetPlans.campaignId} = ${campaigns.id} AND ${budgetPlans.status} = 'approved')`,
        query.waitingForStaff
          ? sql`NOT EXISTS (SELECT 1 FROM ${creativeSets} WHERE ${creativeSets.campaignId} = ${campaigns.id} AND ${creativeSets.status} = 'client_review')`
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
      const setRows = await executor
        .select()
        .from(creativeSets)
        .where(inArray(creativeSets.campaignId, campaignIds))
        .orderBy(desc(creativeSets.version));

      const latestSetByCampaign = new Map<string, typeof creativeSets.$inferSelect>();
      for (const row of setRows) {
        if (!latestSetByCampaign.has(row.campaignId)) {
          latestSetByCampaign.set(row.campaignId, row);
        }
      }

      const latestSetIds = [...latestSetByCampaign.values()].map((s) => s.id);
      const creativeCountsBySet = new Map<string, number>();
      if (latestSetIds.length > 0) {
        const countRows = await executor
          .select({
            creativeSetId: creatives.creativeSetId,
            creativeCount: count(),
          })
          .from(creatives)
          .where(inArray(creatives.creativeSetId, latestSetIds))
          .groupBy(creatives.creativeSetId);
        for (const row of countRows) {
          creativeCountsBySet.set(row.creativeSetId, Number(row.creativeCount));
        }
      }

      const items: CreativeQueueItemRecord[] = campaignRows.map((row) => {
        const latestSet = latestSetByCampaign.get(row.campaignId) ?? null;
        return {
          organisation: {
            id: row.organisationId,
            name: row.organisationName,
          },
          campaign: {
            id: row.campaignId,
            number: row.campaignNumber,
            name: row.campaignName,
            stage: row.campaignStage as CreativeQueueItemRecord['campaign']['stage'],
            startedAt: row.campaignStartedAt,
          },
          creativeSet: latestSet
            ? {
                id: latestSet.id,
                version: latestSet.version,
                status: latestSet.status as ApprovalStatus,
                creativeCount: creativeCountsBySet.get(latestSet.id) ?? 0,
                updatedAt: latestSet.updatedAt,
              }
            : null,
        };
      });

      return { items, total };
    },
  };
}

export function createDrizzleCreativeBoardRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): CreativeBoardRepositoryPort {
  async function nextPositionFor(
    executor: ReturnType<typeof resolveExecutor>,
    table: typeof creativeBoardAssets | typeof creativeBoardIdeas | typeof creativeBoardFolders,
    organisationId: string,
    kind?: BoardAssetKind,
  ): Promise<number> {
    if (table === creativeBoardAssets && kind) {
      const [row] = await executor
        .select({ maxPos: sql<number | null>`max(${creativeBoardAssets.position})` })
        .from(creativeBoardAssets)
        .where(
          and(
            eq(creativeBoardAssets.organisationId, organisationId),
            eq(creativeBoardAssets.kind, kind),
          ),
        );
      return (row?.maxPos ?? -1) + 1;
    }

    const [row] = await executor
      .select({ maxPos: sql<number | null>`max(${table.position})` })
      .from(table)
      .where(eq(table.organisationId, organisationId));
    return (row?.maxPos ?? -1) + 1;
  }

  async function hydrateFolders(
    scope: OrganisationScope,
    folderRows: (typeof creativeBoardFolders.$inferSelect)[],
    tx?: TransactionContext,
  ): Promise<BoardFolderRecord[]> {
    if (folderRows.length === 0) return [];
    const executor = resolveExecutor(db, tx);
    const folderIds = folderRows.map((row) => row.id);

    const [assetRows, textRows] = await Promise.all([
      executor
        .select()
        .from(creativeBoardFolderAssets)
        .where(
          and(
            eq(creativeBoardFolderAssets.organisationId, scope.organisationId),
            inArray(creativeBoardFolderAssets.folderId, folderIds),
          ),
        )
        .orderBy(asc(creativeBoardFolderAssets.position)),
      executor
        .select()
        .from(creativeBoardFolderTextFiles)
        .where(
          and(
            eq(creativeBoardFolderTextFiles.organisationId, scope.organisationId),
            inArray(creativeBoardFolderTextFiles.folderId, folderIds),
          ),
        )
        .orderBy(asc(creativeBoardFolderTextFiles.position)),
    ]);

    const productsByFolder = new Map<string, BoardAssetRecord[]>();
    const backgroundsByFolder = new Map<string, BoardAssetRecord[]>();
    for (const row of assetRows) {
      const mapped = mapFolderAssetRow(row);
      const map = mapped.kind === 'product' ? productsByFolder : backgroundsByFolder;
      const list = map.get(row.folderId) ?? [];
      list.push(mapped);
      map.set(row.folderId, list);
    }

    const textsByFolder = new Map<string, BoardFolderTextFileRecord[]>();
    for (const row of textRows) {
      const list = textsByFolder.get(row.folderId) ?? [];
      list.push(mapFolderTextFileRow(row));
      textsByFolder.set(row.folderId, list);
    }

    return folderRows.map((row) => ({
      id: row.id,
      organisationId: row.organisationId,
      name: row.name,
      position: row.position,
      products: productsByFolder.get(row.id) ?? [],
      backgrounds: backgroundsByFolder.get(row.id) ?? [],
      textFiles: textsByFolder.get(row.id) ?? [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  return {
    async lockOrganisation(scope, tx) {
      const executor = resolveExecutor(db, tx);
      await executor
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.id, scope.organisationId))
        .for('update');
    },

    async getBoard(scope, tx): Promise<CreativeBoardRecord> {
      const executor = resolveExecutor(db, tx);
      const [assetRows, ideaRows, folderRows] = await Promise.all([
        executor
          .select()
          .from(creativeBoardAssets)
          .where(eq(creativeBoardAssets.organisationId, scope.organisationId))
          .orderBy(asc(creativeBoardAssets.position)),
        executor
          .select()
          .from(creativeBoardIdeas)
          .where(eq(creativeBoardIdeas.organisationId, scope.organisationId))
          .orderBy(asc(creativeBoardIdeas.position)),
        executor
          .select()
          .from(creativeBoardFolders)
          .where(eq(creativeBoardFolders.organisationId, scope.organisationId))
          .orderBy(asc(creativeBoardFolders.position)),
      ]);

      const assets = assetRows.map(mapBoardAssetRow);
      const ideas = ideaRows.map(mapBoardIdeaRow);
      const folders = await hydrateFolders(scope, folderRows, tx);
      const selectedIdeaId = ideas.find((idea) => idea.isSelectedFinal)?.id ?? null;

      return {
        products: assets.filter((asset) => asset.kind === 'product'),
        backgrounds: assets.filter((asset) => asset.kind === 'background'),
        ideas,
        folders,
        selectedIdeaId,
      };
    },

    async createAsset(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const position = await nextPositionFor(
        executor,
        creativeBoardAssets,
        scope.organisationId,
        input.kind,
      );
      const now = new Date();
      const [inserted] = await executor
        .insert(creativeBoardAssets)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          kind: input.kind,
          label: input.label,
          imageSrc: input.imageSrc,
          tag: input.tag,
          position,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!inserted) {
        throw new Error('Failed to insert board asset');
      }
      return mapBoardAssetRow(inserted);
    },

    async findAssetById(scope, assetId, tx) {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(creativeBoardAssets)
        .where(
          and(
            eq(creativeBoardAssets.organisationId, scope.organisationId),
            eq(creativeBoardAssets.id, assetId),
          ),
        )
        .limit(1);
      return row ? mapBoardAssetRow(row) : null;
    },

    async deleteAssetAndDependentIdeas(scope, assetId, tx) {
      const executor = resolveExecutor(db, tx);
      const [existing] = await executor
        .select({ id: creativeBoardAssets.id })
        .from(creativeBoardAssets)
        .where(
          and(
            eq(creativeBoardAssets.organisationId, scope.organisationId),
            eq(creativeBoardAssets.id, assetId),
          ),
        )
        .limit(1);
      if (!existing) return false;

      await executor
        .delete(creativeBoardIdeas)
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            or(
              eq(creativeBoardIdeas.productAssetId, assetId),
              eq(creativeBoardIdeas.backgroundAssetId, assetId),
            ),
          ),
        );

      const deleted = await executor
        .delete(creativeBoardAssets)
        .where(
          and(
            eq(creativeBoardAssets.organisationId, scope.organisationId),
            eq(creativeBoardAssets.id, assetId),
          ),
        )
        .returning({ id: creativeBoardAssets.id });
      return deleted.length > 0;
    },

    async createIdea(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const position = await nextPositionFor(executor, creativeBoardIdeas, scope.organisationId);
      const now = new Date();
      const [inserted] = await executor
        .insert(creativeBoardIdeas)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          name: input.name,
          productAssetId: input.productAssetId,
          backgroundAssetId: input.backgroundAssetId,
          description: input.description,
          position,
          isSelectedFinal: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!inserted) {
        throw new Error('Failed to insert board idea');
      }
      return mapBoardIdeaRow(inserted);
    },

    async findIdeaById(scope, ideaId, tx) {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(creativeBoardIdeas)
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            eq(creativeBoardIdeas.id, ideaId),
          ),
        )
        .limit(1);
      return row ? mapBoardIdeaRow(row) : null;
    },

    async updateIdea(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const [updated] = await executor
        .update(creativeBoardIdeas)
        .set({
          name: input.name,
          productAssetId: input.productAssetId,
          backgroundAssetId: input.backgroundAssetId,
          description: input.description,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            eq(creativeBoardIdeas.id, input.ideaId),
          ),
        )
        .returning();
      return updated ? mapBoardIdeaRow(updated) : null;
    },

    async deleteIdea(scope, ideaId, tx) {
      const executor = resolveExecutor(db, tx);
      const deleted = await executor
        .delete(creativeBoardIdeas)
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            eq(creativeBoardIdeas.id, ideaId),
          ),
        )
        .returning({ id: creativeBoardIdeas.id });
      return deleted.length > 0;
    },

    async reorderIdeas(scope, orderedIds, tx) {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      for (const [position, id] of orderedIds.entries()) {
        await executor
          .update(creativeBoardIdeas)
          .set({ position, updatedAt: now })
          .where(
            and(
              eq(creativeBoardIdeas.organisationId, scope.organisationId),
              eq(creativeBoardIdeas.id, id),
            ),
          );
      }
    },

    async selectFinalIdea(scope, ideaId, tx) {
      const executor = resolveExecutor(db, tx);
      const [existing] = await executor
        .select({ id: creativeBoardIdeas.id })
        .from(creativeBoardIdeas)
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            eq(creativeBoardIdeas.id, ideaId),
          ),
        )
        .limit(1);
      if (!existing) return null;

      const now = new Date();
      await executor
        .update(creativeBoardIdeas)
        .set({ isSelectedFinal: false, updatedAt: now })
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            eq(creativeBoardIdeas.isSelectedFinal, true),
          ),
        );

      const [selected] = await executor
        .update(creativeBoardIdeas)
        .set({ isSelectedFinal: true, updatedAt: now })
        .where(
          and(
            eq(creativeBoardIdeas.organisationId, scope.organisationId),
            eq(creativeBoardIdeas.id, ideaId),
          ),
        )
        .returning();
      return selected ? mapBoardIdeaRow(selected) : null;
    },

    async createFolder(scope, name, tx) {
      const executor = resolveExecutor(db, tx);
      const position = await nextPositionFor(executor, creativeBoardFolders, scope.organisationId);
      const now = new Date();
      const [inserted] = await executor
        .insert(creativeBoardFolders)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          name,
          position,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!inserted) {
        throw new Error('Failed to insert board folder');
      }
      return {
        id: inserted.id,
        organisationId: inserted.organisationId,
        name: inserted.name,
        position: inserted.position,
        products: [],
        backgrounds: [],
        textFiles: [],
        createdAt: inserted.createdAt,
        updatedAt: inserted.updatedAt,
      };
    },

    async findFolderById(scope, folderId, tx) {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(creativeBoardFolders)
        .where(
          and(
            eq(creativeBoardFolders.organisationId, scope.organisationId),
            eq(creativeBoardFolders.id, folderId),
          ),
        )
        .limit(1);
      const hydrated = await hydrateFolders(scope, rows, tx);
      return hydrated[0] ?? null;
    },

    async renameFolder(scope, folderId, name, tx) {
      const executor = resolveExecutor(db, tx);
      const [updated] = await executor
        .update(creativeBoardFolders)
        .set({ name, updatedAt: new Date() })
        .where(
          and(
            eq(creativeBoardFolders.organisationId, scope.organisationId),
            eq(creativeBoardFolders.id, folderId),
          ),
        )
        .returning();
      if (!updated) return null;
      const hydrated = await hydrateFolders(scope, [updated], tx);
      return hydrated[0] ?? null;
    },

    async deleteFolder(scope, folderId, tx) {
      const executor = resolveExecutor(db, tx);
      const [existing] = await executor
        .select({ id: creativeBoardFolders.id })
        .from(creativeBoardFolders)
        .where(
          and(
            eq(creativeBoardFolders.organisationId, scope.organisationId),
            eq(creativeBoardFolders.id, folderId),
          ),
        )
        .limit(1);
      if (!existing) return false;

      await executor
        .delete(creativeBoardFolderAssets)
        .where(
          and(
            eq(creativeBoardFolderAssets.organisationId, scope.organisationId),
            eq(creativeBoardFolderAssets.folderId, folderId),
          ),
        );
      await executor
        .delete(creativeBoardFolderTextFiles)
        .where(
          and(
            eq(creativeBoardFolderTextFiles.organisationId, scope.organisationId),
            eq(creativeBoardFolderTextFiles.folderId, folderId),
          ),
        );
      const deleted = await executor
        .delete(creativeBoardFolders)
        .where(
          and(
            eq(creativeBoardFolders.organisationId, scope.organisationId),
            eq(creativeBoardFolders.id, folderId),
          ),
        )
        .returning({ id: creativeBoardFolders.id });
      return deleted.length > 0;
    },

    async reorderFolders(scope, orderedIds, tx) {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      for (const [position, id] of orderedIds.entries()) {
        await executor
          .update(creativeBoardFolders)
          .set({ position, updatedAt: now })
          .where(
            and(
              eq(creativeBoardFolders.organisationId, scope.organisationId),
              eq(creativeBoardFolders.id, id),
            ),
          );
      }
    },

    async replaceFolderContents(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      const [updated] = await executor
        .update(creativeBoardFolders)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          updatedAt: now,
        })
        .where(
          and(
            eq(creativeBoardFolders.organisationId, scope.organisationId),
            eq(creativeBoardFolders.id, input.folderId),
          ),
        )
        .returning();
      if (!updated) return null;

      await executor
        .delete(creativeBoardFolderAssets)
        .where(
          and(
            eq(creativeBoardFolderAssets.organisationId, scope.organisationId),
            eq(creativeBoardFolderAssets.folderId, input.folderId),
          ),
        );
      await executor
        .delete(creativeBoardFolderTextFiles)
        .where(
          and(
            eq(creativeBoardFolderTextFiles.organisationId, scope.organisationId),
            eq(creativeBoardFolderTextFiles.folderId, input.folderId),
          ),
        );

      const toAssetRows = (kind: BoardAssetKind, items: readonly FolderAssetInput[]) =>
        items.map((item, position) => ({
          id: generateId(),
          organisationId: scope.organisationId,
          folderId: input.folderId,
          kind,
          label: item.label,
          imageSrc: item.imageSrc,
          tag: item.tag,
          position,
          createdAt: now,
          updatedAt: now,
        }));

      const assetValues = [
        ...toAssetRows('product', input.products),
        ...toAssetRows('background', input.backgrounds),
      ];
      if (assetValues.length > 0) {
        await executor.insert(creativeBoardFolderAssets).values(assetValues);
      }

      const textValues = input.textFiles.map((file: FolderTextFileInput, position: number) => ({
        id: generateId(),
        organisationId: scope.organisationId,
        folderId: input.folderId,
        name: file.name,
        content: file.content,
        position,
        createdAt: now,
        updatedAt: now,
      }));
      if (textValues.length > 0) {
        await executor.insert(creativeBoardFolderTextFiles).values(textValues);
      }

      const hydrated = await hydrateFolders(scope, [updated], tx);
      return hydrated[0] ?? null;
    },
  };
}

function mapCreativeMediaRow(row: typeof creativeMedia.$inferSelect): CreativeMediaRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    uploadedByUserId: row.uploadedByUserId,
    storageKey: row.storageKey,
    contentType: row.contentType as CreativeMediaContentType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createDrizzleCreativeMediaRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): CreativeMediaRepositoryPort {
  return {
    async create(scope, input, tx) {
      const executor = resolveExecutor(db, tx);
      const now = new Date();
      const [row] = await executor
        .insert(creativeMedia)
        .values({
          id: input.id,
          organisationId: scope.organisationId,
          uploadedByUserId: input.uploadedByUserId,
          storageKey: input.storageKey,
          contentType: input.contentType,
          sizeBytes: input.sizeBytes,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!row) {
        throw new Error('Failed to insert creative media row');
      }
      return mapCreativeMediaRow(row);
    },

    async findById(scope, mediaId, tx) {
      const executor = resolveExecutor(db, tx);
      const [row] = await executor
        .select()
        .from(creativeMedia)
        .where(
          and(
            eq(creativeMedia.organisationId, scope.organisationId),
            eq(creativeMedia.id, mediaId),
          ),
        )
        .limit(1);
      return row ? mapCreativeMediaRow(row) : null;
    },
  };
}
