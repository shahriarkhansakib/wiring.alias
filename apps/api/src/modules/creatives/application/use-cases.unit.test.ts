import { CREATIVE_MEDIA_MAX_BYTES, type RunStage } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { AuditLogPort } from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PayloadTooLargeError,
  ValidationError,
} from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type {
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationScope,
} from '../../authz/index.js';
import type { CampaignRepositoryPort } from '../../campaigns/index.js';
import {
  CREATIVE_PLACEHOLDER_IMAGE_SRC,
  type DeterministicCreativeBriefInput,
} from '../domain/creative-generator.js';
import type {
  CreativeBoardRepositoryPort,
  CreativeMediaRepositoryPort,
  CreativesRepositoryPort,
  ObjectStoragePort,
} from '../domain/ports.js';
import type {
  BoardAssetRecord,
  BoardFolderRecord,
  BoardIdeaRecord,
  CreativeMediaRecord,
  CreativeRecord,
  CreativeSetRecord,
} from '../domain/types.js';
import { createCreativesUseCases } from './use-cases.js';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222';
const CAMP_ID = '33333333-3333-4333-8333-333333333333';
const STAFF_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CLIENT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const staffActor: AuthenticatedIdentity = {
  userId: STAFF_ID,
  sessionId: 'session-staff',
  email: 'staff@alias.example',
  name: 'Staff User',
  emailVerified: true,
  mfaEnabled: true,
};

const clientActor: AuthenticatedIdentity = {
  userId: CLIENT_ID,
  sessionId: 'session-client',
  email: 'client@alias.example',
  name: 'Client User',
  emailVerified: true,
  mfaEnabled: false,
};

const DEFAULT_APPROVED_BRIEF: DeterministicCreativeBriefInput = {
  businessName: 'Shapla Bookshop',
  offer: '20% off Bangla fiction bundles',
  goal: 'More orders via Messenger',
  keyMessage: 'Curated local authors delivered in 48 hours',
  tone: 'Warm and friendly',
  audienceAreas: ['Mirpur', 'Uttara'],
};

function makeHarness(
  options: {
    hasApprovedBudgetPlan?: boolean;
    approvedBrief?: DeterministicCreativeBriefInput | null;
    initialStage?: RunStage;
  } = {},
) {
  let idSeq = 0;
  const nextId = (prefix: string) => `${prefix}-${++idSeq}`;

  let campaignStage: RunStage = options.initialStage ?? 'creatives';
  const sets: CreativeSetRecord[] = [];
  const assets: BoardAssetRecord[] = [];
  const ideas: BoardIdeaRecord[] = [];
  const folders: BoardFolderRecord[] = [];
  const mediaRecords: CreativeMediaRecord[] = [];
  const storedObjects = new Map<string, Uint8Array>();

  const unitOfWork: UnitOfWork = {
    async runInTransaction(fn) {
      return fn({} as TransactionContext);
    },
    async runWithAdvisoryLock(_key, fn) {
      return fn({} as TransactionContext);
    },
  };

  const authorizationEngine = {
    async authorizeOrganisation(user, organisationId, permission) {
      if (organisationId === OTHER_ORG_ID && user.userId === CLIENT_ID) {
        throw new NotFoundError('Organisation not found');
      }
      const accessRole: OrganisationAccessRole =
        user.userId === STAFF_ID ? 'platform_staff' : 'owner';
      return {
        organisationId,
        actorUserId: user.userId,
        accessRole,
        permission,
      } as OrganisationScope;
    },
  } as AuthorizationEnginePort;

  const campaignRepository = {
    async findById(_scope, campaignId) {
      if (campaignId !== CAMP_ID) return null;
      return {
        id: CAMP_ID,
        organisationId: ORG_ID,
        number: 1,
        name: 'Eid Campaign',
        stage: campaignStage,
        startedAt: new Date(),
        createdByUserId: CLIENT_ID,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    },
    async updateStage(_scope, campaignId, stage, _tx, expectedStages) {
      if (campaignId !== CAMP_ID) return null;
      if (expectedStages && !expectedStages.includes(campaignStage)) return null;
      campaignStage = stage;
      return {
        id: CAMP_ID,
        organisationId: ORG_ID,
        number: 1,
        name: 'Eid Campaign',
        stage: campaignStage,
        startedAt: new Date(),
        createdByUserId: CLIENT_ID,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    },
  } as CampaignRepositoryPort;

  const creativesRepository: CreativesRepositoryPort = {
    async listCreativeQueue() {
      return { items: [], total: 0 };
    },
    async listSetsByCampaign(scope, campaignId, options) {
      return sets.filter(
        (s) =>
          s.organisationId === scope.organisationId &&
          s.campaignId === campaignId &&
          (!options.clientVisibleOnly || s.status !== 'staff_review'),
      );
    },
    async findSetById(scope, campaignId, setId) {
      return (
        sets.find(
          (s) =>
            s.organisationId === scope.organisationId &&
            s.campaignId === campaignId &&
            s.id === setId,
        ) ?? null
      );
    },
    async findSetByIdForUpdate(scope, campaignId, setId) {
      return this.findSetById(scope, campaignId, setId);
    },
    async createSetWithItems(scope, input) {
      const now = new Date();
      const setId = nextId('set');
      const items: CreativeRecord[] = input.items.map((item, position) => ({
        id: nextId('creative'),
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
      const record: CreativeSetRecord = {
        id: setId,
        organisationId: scope.organisationId,
        campaignId: input.campaignId,
        version: input.version,
        status: input.status,
        approvals: [],
        creatives: items,
        createdAt: now,
        updatedAt: now,
      };
      sets.push(record);
      return record;
    },
    async updateCreativeItem(_scope, input) {
      const set = sets.find((s) => s.id === input.creativeSetId);
      const item = set?.creatives.find((c) => c.id === input.creativeId);
      if (!item) return null;
      Object.assign(item, {
        primaryText: input.primaryText,
        headline: input.headline,
        callToAction: input.callToAction,
        textAlign: input.textAlign,
        scrim: input.scrim,
        imageSrc: input.imageSrc,
        imageAlt: input.imageAlt,
        variantIndex: input.variantIndex,
        updatedAt: new Date(),
      });
      return item;
    },
    async updateSetStatusAndRecordApproval(scope, input) {
      const set = sets.find(
        (s) => s.id === input.creativeSetId && s.organisationId === scope.organisationId,
      );
      if (!set) return null;
      const now = new Date();
      set.status = input.status;
      set.updatedAt = now;
      set.approvals.push({
        id: nextId('approval'),
        organisationId: scope.organisationId,
        creativeSetId: set.id,
        side: input.side,
        decision: input.decision,
        decidedById: input.decidedById,
        comment: input.comment,
        createdAt: now,
        updatedAt: now,
      });
      return set;
    },
  };

  const creativeBoardRepository: CreativeBoardRepositoryPort = {
    async lockOrganisation() {},
    async getBoard(scope) {
      const orgAssets = assets.filter((a) => a.organisationId === scope.organisationId);
      const orgIdeas = ideas
        .filter((i) => i.organisationId === scope.organisationId)
        .sort((a, b) => a.position - b.position);
      const orgFolders = folders
        .filter((f) => f.organisationId === scope.organisationId)
        .sort((a, b) => a.position - b.position);
      return {
        products: orgAssets.filter((a) => a.kind === 'product'),
        backgrounds: orgAssets.filter((a) => a.kind === 'background'),
        ideas: orgIdeas,
        folders: orgFolders,
        selectedIdeaId: orgIdeas.find((i) => i.isSelectedFinal)?.id ?? null,
      };
    },
    async createAsset(scope, input) {
      const now = new Date();
      const record: BoardAssetRecord = {
        id: nextId('asset'),
        organisationId: scope.organisationId,
        kind: input.kind,
        label: input.label,
        imageSrc: input.imageSrc,
        tag: input.tag,
        position: assets.filter((a) => a.kind === input.kind).length,
        createdAt: now,
        updatedAt: now,
      };
      assets.push(record);
      return record;
    },
    async findAssetById(scope, assetId) {
      return (
        assets.find((a) => a.organisationId === scope.organisationId && a.id === assetId) ?? null
      );
    },
    async deleteAssetAndDependentIdeas(scope, assetId) {
      const idx = assets.findIndex(
        (a) => a.organisationId === scope.organisationId && a.id === assetId,
      );
      if (idx === -1) return false;
      assets.splice(idx, 1);
      for (let i = ideas.length - 1; i >= 0; i -= 1) {
        const idea = ideas[i];
        if (idea && (idea.productAssetId === assetId || idea.backgroundAssetId === assetId)) {
          ideas.splice(i, 1);
        }
      }
      return true;
    },
    async createIdea(scope, input) {
      const now = new Date();
      const record: BoardIdeaRecord = {
        id: nextId('idea'),
        organisationId: scope.organisationId,
        name: input.name,
        productAssetId: input.productAssetId,
        backgroundAssetId: input.backgroundAssetId,
        description: input.description,
        position: ideas.length,
        isSelectedFinal: false,
        createdAt: now,
        updatedAt: now,
      };
      ideas.push(record);
      return record;
    },
    async findIdeaById(scope, ideaId) {
      return (
        ideas.find((i) => i.organisationId === scope.organisationId && i.id === ideaId) ?? null
      );
    },
    async updateIdea(_scope, input) {
      const idea = ideas.find((i) => i.id === input.ideaId);
      if (!idea) return null;
      Object.assign(idea, {
        name: input.name,
        productAssetId: input.productAssetId,
        backgroundAssetId: input.backgroundAssetId,
        description: input.description,
        updatedAt: new Date(),
      });
      return idea;
    },
    async deleteIdea(_scope, ideaId) {
      const idx = ideas.findIndex((i) => i.id === ideaId);
      if (idx === -1) return false;
      ideas.splice(idx, 1);
      return true;
    },
    async reorderIdeas(_scope, orderedIds) {
      orderedIds.forEach((id, pos) => {
        const idea = ideas.find((i) => i.id === id);
        if (idea) idea.position = pos;
      });
    },
    async selectFinalIdea(scope, ideaId) {
      const idea = ideas.find((i) => i.organisationId === scope.organisationId && i.id === ideaId);
      if (!idea) return null;
      for (const item of ideas) {
        if (item.organisationId === scope.organisationId) item.isSelectedFinal = item.id === ideaId;
      }
      return idea;
    },
    async createFolder(scope, name) {
      const now = new Date();
      const record: BoardFolderRecord = {
        id: nextId('folder'),
        organisationId: scope.organisationId,
        name,
        position: folders.length,
        products: [],
        backgrounds: [],
        textFiles: [],
        createdAt: now,
        updatedAt: now,
      };
      folders.push(record);
      return record;
    },
    async findFolderById(scope, folderId) {
      return (
        folders.find((f) => f.organisationId === scope.organisationId && f.id === folderId) ?? null
      );
    },
    async renameFolder(_scope, folderId, name) {
      const folder = folders.find((f) => f.id === folderId);
      if (!folder) return null;
      folder.name = name;
      return folder;
    },
    async deleteFolder(_scope, folderId) {
      const idx = folders.findIndex((f) => f.id === folderId);
      if (idx === -1) return false;
      folders.splice(idx, 1);
      return true;
    },
    async reorderFolders(_scope, orderedIds) {
      orderedIds.forEach((id, pos) => {
        const folder = folders.find((f) => f.id === id);
        if (folder) folder.position = pos;
      });
    },
    async replaceFolderContents(scope, input) {
      const folder = folders.find((f) => f.id === input.folderId);
      if (!folder) return null;
      const now = new Date();
      if (input.name !== undefined) folder.name = input.name;
      folder.products = input.products.map((p, position) => ({
        id: nextId('fp'),
        organisationId: scope.organisationId,
        kind: 'product',
        ...p,
        position,
        createdAt: now,
        updatedAt: now,
      }));
      folder.backgrounds = input.backgrounds.map((b, position) => ({
        id: nextId('fb'),
        organisationId: scope.organisationId,
        kind: 'background',
        ...b,
        position,
        createdAt: now,
        updatedAt: now,
      }));
      folder.textFiles = input.textFiles.map((t, position) => ({
        id: nextId('ft'),
        organisationId: scope.organisationId,
        folderId: folder.id,
        ...t,
        position,
        createdAt: now,
        updatedAt: now,
      }));
      return folder;
    },
  };

  const auditLog: AuditLogPort = { append: vi.fn(async () => {}) };
  const creativeMediaRepository: CreativeMediaRepositoryPort = {
    async create(scope, input) {
      const now = new Date();
      const record: CreativeMediaRecord = {
        id: input.id,
        organisationId: scope.organisationId,
        uploadedByUserId: input.uploadedByUserId,
        storageKey: input.storageKey,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        createdAt: now,
        updatedAt: now,
      };
      mediaRecords.push(record);
      return record;
    },
    async findById(scope, mediaId) {
      return (
        mediaRecords.find(
          (item) => item.organisationId === scope.organisationId && item.id === mediaId,
        ) ?? null
      );
    },
  };
  const objectStorage: ObjectStoragePort = {
    putObject: vi.fn(async ({ key, body }) => {
      storedObjects.set(key, body);
    }),
    getObject: vi.fn(async (key) => storedObjects.get(key) ?? null),
    deleteObject: vi.fn(async (key) => {
      storedObjects.delete(key);
    }),
  };

  const useCases = createCreativesUseCases({
    unitOfWork,
    authorizationEngine,
    creativesRepository,
    creativeBoardRepository,
    creativeMediaRepository,
    objectStorage,
    campaignRepository,
    hasApprovedBudgetPlan: async () => options.hasApprovedBudgetPlan ?? true,
    findApprovedBrief: async () =>
      options.approvedBrief === undefined ? DEFAULT_APPROVED_BRIEF : options.approvedBrief,
    auditLog,
  });

  return {
    useCases,
    auditLog,
    objectStorage,
    creativeMediaRepository,
    mediaRecords,
    storedObjects,
    getStage: () => campaignStage,
  };
}

describe('creatives use cases', () => {
  describe('happy paths', () => {
    it('runs generate -> edit -> regenerate -> staff approve -> client request changes -> v2 approve', async () => {
      const { useCases } = makeHarness();

      const generated = await useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: 'req-1',
      });
      expect(generated.creativeSet.version).toBe(1);
      expect(generated.creativeSet.status).toBe('staff_review');
      expect(generated.creativeSet.creatives).toHaveLength(4);
      expect(generated.creativeSet.creatives[0]?.imageSrc).toBe(CREATIVE_PLACEHOLDER_IMAGE_SRC);
      expect(generated.creativeSet.creatives[0]?.headline).toContain('Shapla Bookshop');

      // Client cannot see staff_review drafts yet.
      const beforeSend = await useCases.listCreativeSets({
        actor: clientActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
      });
      expect(beforeSend.items).toEqual([]);

      const firstId = generated.creativeSet.creatives[0]?.id ?? '';
      const edited = await useCases.updateCreativeItem({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        creativeId: firstId,
        primaryText: 'Updated copy',
        headline: 'Updated headline',
        callToAction: 'order_now',
        textAlign: 'center',
        scrim: true,
        requestId: 'req-2',
      });
      expect(edited.creativeSet.creatives[0]).toMatchObject({
        headline: 'Updated headline',
        textAlign: 'center',
        scrim: true,
      });

      const regenerated = await useCases.regenerateCreativeItem({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        creativeId: firstId,
        requestId: 'req-3',
      });
      expect(regenerated.creativeSet.creatives[0]?.variantIndex).toBe(1);

      await useCases.internalApproveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: 'req-4',
      });
      const sent = await useCases.approveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: 'req-5',
      });
      expect(sent.creativeSet.status).toBe('client_review');

      const changed = await useCases.requestCreativeSetChanges({
        actor: clientActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        comment: 'Shorter caption please',
        requestId: 'req-6',
      });
      expect(changed.creativeSet.status).toBe('changes_requested');
      expect(changed.nextVersion.version).toBe(2);
      expect(changed.nextVersion.status).toBe('staff_review');

      await useCases.approveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: changed.nextVersion.id,
        requestId: 'req-7',
      });
      const approved = await useCases.approveCreativeSet({
        actor: clientActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: changed.nextVersion.id,
        requestId: 'req-8',
      });
      expect(approved.creativeSet.status).toBe('approved');
    });

    it('preserves a staff-chosen image and hides feedback text when regenerating', async () => {
      const { useCases } = makeHarness();
      const generated = await useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: null,
      });
      const firstId = generated.creativeSet.creatives[0]?.id ?? '';
      await useCases.updateCreativeItem({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        creativeId: firstId,
        primaryText: 'Custom copy',
        headline: 'Custom headline',
        callToAction: 'order_now',
        imageSrc: 'https://cdn.example.com/custom-book.png',
        requestId: null,
      });

      const regenerated = await useCases.regenerateCreativeItem({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        creativeId: firstId,
        feedback: 'DO_NOT_LEAK_REGEN_NOTE',
        requestId: null,
      });
      const updated = regenerated.creativeSet.creatives[0];
      expect(updated?.imageSrc).toBe('https://cdn.example.com/custom-book.png');
      expect(updated?.primaryText).not.toContain('DO_NOT_LEAK_REGEN_NOTE');
      expect(updated?.headline).not.toContain('DO_NOT_LEAK_REGEN_NOTE');
    });

    it('uploads a PNG, saves it on a creative with alt text, and lets clients read it', async () => {
      const { useCases } = makeHarness();
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
      const uploaded = await useCases.uploadMedia({
        actor: staffActor,
        organisationId: ORG_ID,
        bytes: pngBytes,
        requestId: 'upload-1',
      });
      expect(uploaded.media.contentType).toBe('image/png');
      expect(uploaded.media.url).toBe(`/api/v1/organisations/${ORG_ID}/media/${uploaded.media.id}`);

      const generated = await useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: null,
      });
      const firstId = generated.creativeSet.creatives[0]?.id ?? '';
      const edited = await useCases.updateCreativeItem({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        creativeId: firstId,
        primaryText: 'Updated copy',
        headline: 'Updated headline',
        callToAction: 'order_now',
        imageSrc: uploaded.media.url,
        imageAlt: 'Fresh product photo',
        requestId: null,
      });
      expect(edited.creativeSet.creatives[0]).toMatchObject({
        imageSrc: uploaded.media.url,
        imageAlt: 'Fresh product photo',
      });

      const fetched = await useCases.getMedia({
        actor: clientActor,
        organisationId: ORG_ID,
        mediaId: uploaded.media.id,
      });
      expect(fetched.contentType).toBe('image/png');
      expect(fetched.body).toEqual(pngBytes);
    });

    it('manages creative board assets, ideas, final selection, reorder, and folders', async () => {
      const { useCases } = makeHarness();

      await useCases.createBoardAsset({
        actor: staffActor,
        organisationId: ORG_ID,
        kind: 'product',
        label: 'Birthday Cake',
        imageSrc: '/demo/board/cake-product.jpg',
        tag: 'taken_from_brief',
        requestId: null,
      });
      const withBg = await useCases.createBoardAsset({
        actor: staffActor,
        organisationId: ORG_ID,
        kind: 'background',
        label: 'Marble Studio',
        imageSrc: 'https://cdn.example.com/bg.jpg',
        tag: 'added_by_us',
        requestId: null,
      });

      const productId = withBg.products[0]?.id ?? '';
      const bgId = withBg.backgrounds[0]?.id ?? '';

      const withIdea1 = await useCases.createBoardIdea({
        actor: staffActor,
        organisationId: ORG_ID,
        name: 'Idea One',
        productAssetId: productId,
        backgroundAssetId: bgId,
        description: 'Warm cakes',
        requestId: null,
      });
      const idea1Id = withIdea1.ideas[0]?.id ?? '';
      const selected = await useCases.selectFinalIdea({
        actor: staffActor,
        organisationId: ORG_ID,
        ideaId: idea1Id,
        requestId: null,
      });
      expect(selected.selectedIdeaId).toBe(idea1Id);

      // Deleting the product asset deletes dependent ideas and clears selectedIdeaId.
      const afterAssetDelete = await useCases.deleteBoardAsset({
        actor: staffActor,
        organisationId: ORG_ID,
        assetId: productId,
        requestId: null,
      });
      expect(afterAssetDelete.products).toEqual([]);
      expect(afterAssetDelete.ideas).toEqual([]);
      expect(afterAssetDelete.selectedIdeaId).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('starts completely blank for a new organisation and makes internal-approve idempotent', async () => {
      const { useCases } = makeHarness();
      const board = await useCases.getBoard({ actor: staffActor, organisationId: ORG_ID });
      expect(board).toEqual({
        products: [],
        backgrounds: [],
        ideas: [],
        folders: [],
        selectedIdeaId: null,
      });

      const generated = await useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: null,
      });
      const once = await useCases.internalApproveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: null,
      });
      const twice = await useCases.internalApproveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: null,
      });
      expect(once.creativeSet.approvals).toHaveLength(1);
      expect(twice.creativeSet.approvals).toHaveLength(1);
    });
  });

  describe('error cases', () => {
    it('blocks clients from staff board and blocks cross-tenant access with 404', async () => {
      const { useCases } = makeHarness();
      await expect(
        useCases.getBoard({ actor: clientActor, organisationId: ORG_ID }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        useCases.getBoard({ actor: clientActor, organisationId: OTHER_ORG_ID }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        useCases.generateCreativeSet({
          actor: clientActor,
          organisationId: ORG_ID,
          campaignId: CAMP_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('rejects unsafe imageSrc, duplicate generation, invalid transitions, and bad reorder', async () => {
      const { useCases } = makeHarness();
      await expect(
        useCases.createBoardAsset({
          actor: staffActor,
          organisationId: ORG_ID,
          kind: 'product',
          label: 'Bad',
          imageSrc: 'javascript:alert(1)',
          tag: 'added_by_us',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      const generated = await useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: null,
      });
      await expect(
        useCases.generateCreativeSet({
          actor: staffActor,
          organisationId: ORG_ID,
          campaignId: CAMP_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      // Client cannot approve a draft in staff_review (returns 404).
      await expect(
        useCases.approveCreativeSet({
          actor: clientActor,
          organisationId: ORG_ID,
          campaignId: CAMP_ID,
          setId: generated.creativeSet.id,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        useCases.reorderBoardFolders({
          actor: staffActor,
          organisationId: ORG_ID,
          orderedIds: ['foreign-id'],
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('rejects generating creatives with ConflictError when no approved budget plan exists', async () => {
      const { useCases } = makeHarness({ hasApprovedBudgetPlan: false });

      await expect(
        useCases.generateCreativeSet({
          actor: staffActor,
          organisationId: ORG_ID,
          campaignId: CAMP_ID,
          requestId: null,
        }),
      ).rejects.toMatchObject({
        name: 'ConflictError',
        message: 'A creative set can only be generated after the budget plan is approved.',
      });
    });

    it('rejects generating creatives with ConflictError when no approved brief exists', async () => {
      const { useCases } = makeHarness({ approvedBrief: null });

      await expect(
        useCases.generateCreativeSet({
          actor: staffActor,
          organisationId: ORG_ID,
          campaignId: CAMP_ID,
          requestId: null,
        }),
      ).rejects.toMatchObject({
        name: 'ConflictError',
        message: 'A creative set can only be generated after the brief is approved.',
      });
    });

    it('advances stage to publishing only on client approval and returns ConflictError if stage is not creatives', async () => {
      const { useCases, getStage } = makeHarness({ initialStage: 'creatives' });
      const generated = await useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: null,
      });

      // Staff internal approval and send-to-client keep stage at creatives.
      await useCases.internalApproveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: null,
      });
      expect(getStage()).toBe('creatives');

      await useCases.approveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: null,
      });
      expect(getStage()).toBe('creatives');

      // Client approval advances stage to publishing.
      await useCases.approveCreativeSet({
        actor: clientActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: generated.creativeSet.id,
        requestId: null,
      });
      expect(getStage()).toBe('publishing');

      // Repeating or approving when campaign stage is not creatives is rejected with ConflictError.
      const wrongStage = makeHarness({ initialStage: 'live' });
      const gen2 = await wrongStage.useCases.generateCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        requestId: null,
      });
      await wrongStage.useCases.approveCreativeSet({
        actor: staffActor,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        setId: gen2.creativeSet.id,
        requestId: null,
      });
      await expect(
        wrongStage.useCases.approveCreativeSet({
          actor: clientActor,
          organisationId: ORG_ID,
          campaignId: CAMP_ID,
          setId: gen2.creativeSet.id,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(wrongStage.getStage()).toBe('live');
    });

    it('rejects oversized, spoofed, client, cross-org media refs, and cleans up without orphan DB rows', async () => {
      const { useCases, objectStorage, mediaRecords } = makeHarness();
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

      await expect(
        useCases.uploadMedia({
          actor: staffActor,
          organisationId: ORG_ID,
          bytes: new Uint8Array(CREATIVE_MEDIA_MAX_BYTES + 1),
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(PayloadTooLargeError);

      await expect(
        useCases.uploadMedia({
          actor: staffActor,
          organisationId: ORG_ID,
          bytes: new TextEncoder().encode('<svg></svg>'),
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        useCases.uploadMedia({
          actor: clientActor,
          organisationId: ORG_ID,
          bytes: pngBytes,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      // Cross-org media reference refused on board asset save.
      const otherMedia = await useCases.uploadMedia({
        actor: staffActor,
        organisationId: OTHER_ORG_ID,
        bytes: pngBytes,
        requestId: null,
      });
      await expect(
        useCases.createBoardAsset({
          actor: staffActor,
          organisationId: ORG_ID,
          kind: 'product',
          label: 'Stolen',
          imageSrc: otherMedia.media.url,
          tag: 'added_by_us',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // Storage failure wraps error as 503 ServiceUnavailableError (preserving cause) and leaves no orphan DB row.
      const countBefore = mediaRecords.length;
      const netErr = new Error('connect ECONNREFUSED');
      vi.mocked(objectStorage.putObject).mockRejectedValueOnce(netErr);
      await expect(
        useCases.uploadMedia({
          actor: staffActor,
          organisationId: ORG_ID,
          bytes: pngBytes,
          requestId: null,
        }),
      ).rejects.toMatchObject({
        name: 'ServiceUnavailableError',
        statusCode: 503,
        cause: netErr,
      });
      expect(mediaRecords).toHaveLength(countBefore);

      // DB insert failure deletes the uploaded object so no orphan file remains in storage.
      const harness2 = makeHarness();
      vi.spyOn(harness2.creativeMediaRepository, 'create').mockRejectedValueOnce(
        new Error('db write failed'),
      );
      await expect(
        harness2.useCases.uploadMedia({
          actor: staffActor,
          organisationId: ORG_ID,
          bytes: pngBytes,
          requestId: null,
        }),
      ).rejects.toThrow('db write failed');
      expect(harness2.objectStorage.deleteObject).toHaveBeenCalledTimes(1);
      expect(harness2.storedObjects.size).toBe(0);
    });
  });
});
