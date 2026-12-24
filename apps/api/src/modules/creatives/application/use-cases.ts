import {
  type BoardAssetDto,
  type BoardFolderDto,
  type BoardFolderTextFileDto,
  type BoardIdeaDto,
  buildCreativeMediaUrl,
  type CallToAction,
  CREATIVE_MEDIA_MAX_BYTES,
  type CreativeBoardResponse,
  type CreativeItemDto,
  type CreativeMediaContentType,
  type CreativeQueueResponse,
  type CreativeSetApprovalDto,
  type CreativeSetDto,
  type CreativeSetResponse,
  type CreativeTextAlign,
  type FolderAssetInput,
  type FolderTextFileInput,
  isSafeImageSrc,
  type ListCreativeSetsResponse,
  parseCreativeMediaPath,
  RequestCreativeSetChangesRequestSchema,
  type RequestCreativeSetChangesResponse,
  SafeImageSrcSchema,
  type UploadedMediaDto,
  type UploadMediaResponse,
} from '@alias/contracts';
import type { AuditLogPort } from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PayloadTooLargeError,
  ServiceUnavailableError,
  ValidationError,
} from '../../../shared/errors.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import {
  type CampaignRepositoryPort,
  POST_APPROVAL_CAMPAIGN_STAGE,
} from '../../campaigns/index.js';
import {
  type DeterministicCreativeBriefInput,
  generateDeterministicCreatives,
  regenerateDeterministicCreative,
} from '../domain/creative-generator.js';
import { buildCreativeMediaStorageKey, detectImageFormat } from '../domain/media.js';
import type {
  CreativeBoardRepositoryPort,
  CreativeMediaRepositoryPort,
  CreativesRepositoryPort,
  ObjectStoragePort,
} from '../domain/ports.js';
import {
  type BoardAssetRecord,
  type BoardFolderRecord,
  type BoardFolderTextFileRecord,
  type BoardIdeaRecord,
  type CreativeBoardRecord,
  type CreativeMediaRecord,
  type CreativeRecord,
  type CreativeSetApprovalRecord,
  type CreativeSetRecord,
  isStaffInternallyApproved,
} from '../domain/types.js';

function assertStaff(scope: OrganisationScope): void {
  if (scope.accessRole !== 'platform_staff') {
    throw new ForbiddenError('Only Alias staff can perform this action');
  }
}

function assertValidImageSrc(value: string): void {
  if (!isSafeImageSrc(value) || !SafeImageSrcSchema.safeParse(value).success) {
    throw new ValidationError(
      'Image URL must be an https:// URL, an app-served /demo/ path, or an uploaded media path',
    );
  }
}

function toUploadedMediaDto(record: CreativeMediaRecord): UploadedMediaDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    url: buildCreativeMediaUrl(record.organisationId, record.id),
    contentType: record.contentType,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt.toISOString(),
  };
}

function assertExactPermutation(
  existingIds: readonly string[],
  orderedIds: readonly string[],
): void {
  if (existingIds.length !== orderedIds.length) {
    throw new ValidationError('orderedIds must contain every item id exactly once');
  }
  const existingSet = new Set(existingIds);
  const seen = new Set<string>();
  for (const id of orderedIds) {
    if (!existingSet.has(id) || seen.has(id)) {
      throw new ValidationError('orderedIds must contain every item id exactly once');
    }
    seen.add(id);
  }
}

function toApprovalDto(record: CreativeSetApprovalRecord): CreativeSetApprovalDto {
  return {
    id: record.id,
    side: record.side,
    decision: record.decision,
    decidedById: record.decidedById,
    comment: record.comment,
    createdAt: record.createdAt.toISOString(),
  };
}

function toCreativeItemDto(record: CreativeRecord): CreativeItemDto {
  return {
    id: record.id,
    placement: record.placement,
    imageSrc: record.imageSrc,
    imageAlt: record.imageAlt,
    primaryText: record.primaryText,
    headline: record.headline,
    callToAction: record.callToAction,
    textAlign: record.textAlign,
    scrim: record.scrim,
    position: record.position,
    variantIndex: record.variantIndex,
  };
}

function toCreativeSetDto(record: CreativeSetRecord): CreativeSetDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    campaignId: record.campaignId,
    version: record.version,
    status: record.status,
    approvals: record.approvals.map(toApprovalDto),
    creatives: record.creatives.map(toCreativeItemDto),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toAssetDto(record: BoardAssetRecord): BoardAssetDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    kind: record.kind,
    label: record.label,
    imageSrc: record.imageSrc,
    tag: record.tag,
    position: record.position,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toIdeaDto(record: BoardIdeaRecord): BoardIdeaDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    name: record.name,
    productAssetId: record.productAssetId,
    backgroundAssetId: record.backgroundAssetId,
    description: record.description,
    position: record.position,
    isSelectedFinal: record.isSelectedFinal,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toTextFileDto(record: BoardFolderTextFileRecord): BoardFolderTextFileDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    folderId: record.folderId,
    name: record.name,
    content: record.content,
    position: record.position,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toFolderDto(record: BoardFolderRecord): BoardFolderDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    name: record.name,
    position: record.position,
    products: record.products.map(toAssetDto),
    backgrounds: record.backgrounds.map(toAssetDto),
    textFiles: record.textFiles.map(toTextFileDto),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toBoardResponse(board: CreativeBoardRecord): CreativeBoardResponse {
  return {
    products: board.products.map(toAssetDto),
    backgrounds: board.backgrounds.map(toAssetDto),
    ideas: board.ideas.map(toIdeaDto),
    folders: board.folders.map(toFolderDto),
    selectedIdeaId: board.selectedIdeaId,
  };
}

export interface CreativesUseCases {
  listCreativeQueue(input: {
    actor: AuthenticatedIdentity;
    page: number;
    limit: number;
  }): Promise<CreativeQueueResponse>;

  listCreativeSets(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
  }): Promise<ListCreativeSetsResponse>;

  generateCreativeSet(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
    requestId: string | null;
  }): Promise<CreativeSetResponse>;

  updateCreativeItem(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
    setId: string;
    creativeId: string;
    primaryText: string;
    headline: string;
    callToAction: CallToAction;
    textAlign?: CreativeTextAlign;
    scrim?: boolean;
    imageSrc?: string;
    imageAlt?: string;
    requestId: string | null;
  }): Promise<CreativeSetResponse>;

  regenerateCreativeItem(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
    setId: string;
    creativeId: string;
    feedback?: string;
    requestId: string | null;
  }): Promise<CreativeSetResponse>;

  internalApproveCreativeSet(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
    setId: string;
    requestId: string | null;
  }): Promise<CreativeSetResponse>;

  approveCreativeSet(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
    setId: string;
    requestId: string | null;
  }): Promise<CreativeSetResponse>;

  requestCreativeSetChanges(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    campaignId: string;
    setId: string;
    comment: string;
    requestId: string | null;
  }): Promise<RequestCreativeSetChangesResponse>;

  getBoard(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
  }): Promise<CreativeBoardResponse>;

  createBoardAsset(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    kind: 'product' | 'background';
    label: string;
    imageSrc: string;
    tag: 'taken_from_brief' | 'added_by_us' | 'created_by_agents';
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  deleteBoardAsset(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    assetId: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  createBoardIdea(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    name: string;
    productAssetId: string;
    backgroundAssetId: string;
    description: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  updateBoardIdea(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    ideaId: string;
    name?: string;
    productAssetId?: string;
    backgroundAssetId?: string;
    description?: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  deleteBoardIdea(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    ideaId: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  reorderBoardIdeas(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    orderedIds: readonly string[];
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  selectFinalIdea(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    ideaId: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  createBoardFolder(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    name: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  renameBoardFolder(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    folderId: string;
    name: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  deleteBoardFolder(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    folderId: string;
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  reorderBoardFolders(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    orderedIds: readonly string[];
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  saveBoardFolderContents(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    folderId: string;
    name?: string;
    products: readonly FolderAssetInput[];
    backgrounds: readonly FolderAssetInput[];
    textFiles: readonly FolderTextFileInput[];
    requestId: string | null;
  }): Promise<CreativeBoardResponse>;

  uploadMedia(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    bytes: Uint8Array;
    requestId: string | null;
  }): Promise<UploadMediaResponse>;

  getMedia(input: {
    actor: AuthenticatedIdentity;
    organisationId: string;
    mediaId: string;
  }): Promise<{ contentType: CreativeMediaContentType; body: Uint8Array }>;
}

export function createCreativesUseCases(deps: {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  creativesRepository: CreativesRepositoryPort;
  creativeBoardRepository: CreativeBoardRepositoryPort;
  creativeMediaRepository: CreativeMediaRepositoryPort;
  objectStorage: ObjectStoragePort;
  campaignRepository: CampaignRepositoryPort;
  hasApprovedBudgetPlan: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<boolean>;
  findApprovedBrief: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<DeterministicCreativeBriefInput | null>;
  auditLog: AuditLogPort;
}): CreativesUseCases {
  async function requireCampaignInOrg(
    scope: OrganisationScope,
    campaignId: string,
    tx: TransactionContext,
  ) {
    const campaign = await deps.campaignRepository.findById(scope, campaignId, tx);
    if (!campaign) {
      throw new NotFoundError('Campaign not found');
    }
    return campaign;
  }

  async function requireIdeaAssets(
    scope: OrganisationScope,
    productAssetId: string,
    backgroundAssetId: string,
    tx: TransactionContext,
  ) {
    const [product, background] = await Promise.all([
      deps.creativeBoardRepository.findAssetById(scope, productAssetId, tx),
      deps.creativeBoardRepository.findAssetById(scope, backgroundAssetId, tx),
    ]);
    if (product?.kind !== 'product') {
      throw new NotFoundError('Product asset not found');
    }
    if (background?.kind !== 'background') {
      throw new NotFoundError('Background asset not found');
    }
  }

  async function assertValidOwnedImageSrc(
    scope: OrganisationScope,
    value: string,
    tx: TransactionContext,
  ): Promise<void> {
    assertValidImageSrc(value);
    const mediaPath = parseCreativeMediaPath(value);
    if (!mediaPath) return;
    if (mediaPath.organisationId !== scope.organisationId.toLowerCase()) {
      throw new ValidationError('Uploaded image must belong to this organisation');
    }
    const media = await deps.creativeMediaRepository.findById(scope, mediaPath.mediaId, tx);
    if (!media) {
      throw new ValidationError('Referenced uploaded image was not found');
    }
  }

  return {
    async listCreativeQueue(input) {
      await deps.authorizationEngine.requirePlatformAccess(input.actor, 'platform:status:read');
      const accessibleIds = await deps.authorizationEngine.findAccessibleOrganisationIds(
        input.actor,
      );
      if (!deps.creativesRepository.listCreativeQueue) {
        return {
          items: [],
          pagination: { page: input.page, limit: input.limit, total: 0, totalPages: 0 },
        };
      }
      const { items, total } = await deps.creativesRepository.listCreativeQueue(accessibleIds, {
        page: input.page,
        limit: input.limit,
      });
      return {
        items: items.map((item) => ({
          organisation: item.organisation,
          campaign: {
            ...item.campaign,
            startedAt: item.campaign.startedAt.toISOString(),
          },
          creativeSet: item.creativeSet
            ? {
                ...item.creativeSet,
                updatedAt: item.creativeSet.updatedAt.toISOString(),
              }
            : null,
        })),
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },

    async listCreativeSets(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:read',
          tx,
        );
        await requireCampaignInOrg(scope, input.campaignId, tx);
        const sets = await deps.creativesRepository.listSetsByCampaign(
          scope,
          input.campaignId,
          { clientVisibleOnly: scope.accessRole !== 'platform_staff' },
          tx,
        );
        return {
          items: sets.map(toCreativeSetDto),
          total: sets.length,
        };
      });
    },

    async generateCreativeSet(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await requireCampaignInOrg(scope, input.campaignId, tx);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);

        const existing = await deps.creativesRepository.listSetsByCampaign(
          scope,
          input.campaignId,
          { clientVisibleOnly: false },
          tx,
        );
        if (existing.length > 0) {
          throw new ConflictError('This campaign already has a creative set.');
        }

        const hasApprovedPlan = await deps.hasApprovedBudgetPlan(scope, input.campaignId, tx);
        if (!hasApprovedPlan) {
          throw new ConflictError(
            'A creative set can only be generated after the budget plan is approved.',
          );
        }

        const approvedBrief = await deps.findApprovedBrief(scope, input.campaignId, tx);
        if (!approvedBrief) {
          throw new ConflictError(
            'A creative set can only be generated after the brief is approved.',
          );
        }

        const items = generateDeterministicCreatives(approvedBrief);

        const created = await deps.creativesRepository.createSetWithItems(
          scope,
          {
            campaignId: input.campaignId,
            version: 1,
            status: 'staff_review',
            items,
          },
          tx,
        );

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_set.generate',
            outcome: 'success',
            targetType: 'creative_set',
            targetId: created.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId, campaignId: input.campaignId },
          },
          tx,
        );

        return { creativeSet: toCreativeSetDto(created) };
      });
    },

    async updateCreativeItem(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        if (input.imageSrc !== undefined) {
          await assertValidOwnedImageSrc(scope, input.imageSrc, tx);
        }
        await requireCampaignInOrg(scope, input.campaignId, tx);

        const set = await deps.creativesRepository.findSetByIdForUpdate(
          scope,
          input.campaignId,
          input.setId,
          tx,
        );
        if (!set) {
          throw new NotFoundError('Creative set not found');
        }
        if (set.status !== 'staff_review') {
          throw new ConflictError('Creatives can only be edited while in staff review.');
        }

        const item = set.creatives.find((c) => c.id === input.creativeId);
        if (!item) {
          throw new NotFoundError('Creative not found');
        }

        await deps.creativesRepository.updateCreativeItem(
          scope,
          {
            creativeSetId: set.id,
            creativeId: item.id,
            primaryText: input.primaryText.trim(),
            headline: input.headline.trim(),
            callToAction: input.callToAction,
            textAlign: input.textAlign ?? item.textAlign,
            scrim: input.scrim ?? item.scrim,
            imageSrc: input.imageSrc ?? item.imageSrc,
            imageAlt: input.imageAlt !== undefined ? input.imageAlt.trim() : item.imageAlt,
            variantIndex: item.variantIndex,
          },
          tx,
        );

        const refreshed = await deps.creativesRepository.findSetById(
          scope,
          input.campaignId,
          set.id,
          tx,
        );
        if (!refreshed) {
          throw new NotFoundError('Creative set not found');
        }

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_item.update',
            outcome: 'success',
            targetType: 'creative',
            targetId: item.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId, creativeSetId: set.id },
          },
          tx,
        );

        return { creativeSet: toCreativeSetDto(refreshed) };
      });
    },

    async regenerateCreativeItem(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await requireCampaignInOrg(scope, input.campaignId, tx);

        const set = await deps.creativesRepository.findSetByIdForUpdate(
          scope,
          input.campaignId,
          input.setId,
          tx,
        );
        if (!set) {
          throw new NotFoundError('Creative set not found');
        }
        if (set.status !== 'staff_review') {
          throw new ConflictError('Creatives can only be regenerated while in staff review.');
        }

        const item = set.creatives.find((c) => c.id === input.creativeId);
        if (!item) {
          throw new NotFoundError('Creative not found');
        }

        const approvedBrief = await deps.findApprovedBrief(scope, input.campaignId, tx);
        if (!approvedBrief) {
          throw new ConflictError(
            'A creative can only be regenerated after the brief is approved.',
          );
        }

        const regenerated = regenerateDeterministicCreative({
          brief: approvedBrief,
          placement: item.placement,
          currentVariantIndex: item.variantIndex,
          currentImageSrc: item.imageSrc,
          currentImageAlt: item.imageAlt,
          feedback: input.feedback,
        });

        await deps.creativesRepository.updateCreativeItem(
          scope,
          {
            creativeSetId: set.id,
            creativeId: item.id,
            primaryText: regenerated.creative.primaryText,
            headline: regenerated.creative.headline,
            callToAction: regenerated.creative.callToAction,
            textAlign: item.textAlign,
            scrim: item.scrim,
            imageSrc: regenerated.creative.imageSrc,
            imageAlt: regenerated.creative.imageAlt,
            variantIndex: regenerated.variantIndex,
          },
          tx,
        );

        const refreshed = await deps.creativesRepository.findSetById(
          scope,
          input.campaignId,
          set.id,
          tx,
        );
        if (!refreshed) {
          throw new NotFoundError('Creative set not found');
        }

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_item.regenerate',
            outcome: 'success',
            targetType: 'creative',
            targetId: item.id,
            requestId: input.requestId,
            metadata: {
              organisationId: scope.organisationId,
              creativeSetId: set.id,
              nextIndex: regenerated.variantIndex,
            },
          },
          tx,
        );

        return { creativeSet: toCreativeSetDto(refreshed) };
      });
    },

    async internalApproveCreativeSet(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await requireCampaignInOrg(scope, input.campaignId, tx);

        const set = await deps.creativesRepository.findSetByIdForUpdate(
          scope,
          input.campaignId,
          input.setId,
          tx,
        );
        if (!set) {
          throw new NotFoundError('Creative set not found');
        }
        if (set.status !== 'staff_review') {
          throw new ConflictError('Only creative sets in staff review can be internally approved.');
        }
        if (isStaffInternallyApproved(set.approvals)) {
          return { creativeSet: toCreativeSetDto(set) };
        }

        const updated = await deps.creativesRepository.updateSetStatusAndRecordApproval(
          scope,
          {
            creativeSetId: set.id,
            status: 'staff_review',
            side: 'staff',
            decision: 'internal_approved',
            decidedById: input.actor.userId,
            comment: null,
          },
          tx,
        );
        if (!updated) {
          throw new NotFoundError('Creative set not found');
        }

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_set.internal_approve',
            outcome: 'success',
            targetType: 'creative_set',
            targetId: set.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );

        return { creativeSet: toCreativeSetDto(updated) };
      });
    },

    async approveCreativeSet(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        await requireCampaignInOrg(scope, input.campaignId, tx);

        const set = await deps.creativesRepository.findSetByIdForUpdate(
          scope,
          input.campaignId,
          input.setId,
          tx,
        );
        if (!set) {
          throw new NotFoundError('Creative set not found');
        }

        const isStaff = scope.accessRole === 'platform_staff';
        if (isStaff) {
          if (set.status !== 'staff_review') {
            throw new ConflictError(
              'Only creative sets in staff review can be sent to the client.',
            );
          }
          const updated = await deps.creativesRepository.updateSetStatusAndRecordApproval(
            scope,
            {
              creativeSetId: set.id,
              status: 'client_review',
              side: 'staff',
              decision: 'approved',
              decidedById: input.actor.userId,
              comment: null,
            },
            tx,
          );
          if (!updated) {
            throw new NotFoundError('Creative set not found');
          }
          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType: 'admin',
              action: 'creative_set.approve_staff',
              outcome: 'success',
              targetType: 'creative_set',
              targetId: set.id,
              requestId: input.requestId,
              metadata: { organisationId: scope.organisationId },
            },
            tx,
          );
          return { creativeSet: toCreativeSetDto(updated) };
        }

        if (set.status === 'staff_review') {
          throw new NotFoundError('Creative set not found');
        }
        if (set.status !== 'client_review') {
          throw new ConflictError('Only creative sets in client review can be approved.');
        }

        const updated = await deps.creativesRepository.updateSetStatusAndRecordApproval(
          scope,
          {
            creativeSetId: set.id,
            status: 'approved',
            side: 'client',
            decision: 'approved',
            decidedById: input.actor.userId,
            comment: null,
          },
          tx,
        );
        if (!updated) {
          throw new NotFoundError('Creative set not found');
        }
        const advancedCampaign = await deps.campaignRepository.updateStage(
          scope,
          input.campaignId,
          POST_APPROVAL_CAMPAIGN_STAGE.creatives,
          tx,
          ['creatives'],
        );
        if (!advancedCampaign) {
          throw new ConflictError(
            'Campaign stage must be "creatives" before advancing to "publishing".',
          );
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'user',
            action: 'creative_set.approve_client',
            outcome: 'success',
            targetType: 'creative_set',
            targetId: set.id,
            requestId: input.requestId,
            metadata: {
              organisationId: scope.organisationId,
              campaignId: input.campaignId,
              nextStage: advancedCampaign.stage,
            },
          },
          tx,
        );
        return { creativeSet: toCreativeSetDto(updated) };
      });
    },

    async requestCreativeSetChanges(input) {
      const parsed = RequestCreativeSetChangesRequestSchema.safeParse({ comment: input.comment });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? 'Change request comment is required',
        );
      }

      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        if (scope.accessRole === 'platform_staff') {
          throw new ForbiddenError('Only the client can request changes on a creative set');
        }
        await requireCampaignInOrg(scope, input.campaignId, tx);

        const set = await deps.creativesRepository.findSetByIdForUpdate(
          scope,
          input.campaignId,
          input.setId,
          tx,
        );
        if (!set || set.status === 'staff_review') {
          throw new NotFoundError('Creative set not found');
        }
        if (set.status !== 'client_review') {
          throw new ConflictError('Changes can only be requested during client review.');
        }

        const updated = await deps.creativesRepository.updateSetStatusAndRecordApproval(
          scope,
          {
            creativeSetId: set.id,
            status: 'changes_requested',
            side: 'client',
            decision: 'changes_requested',
            decidedById: input.actor.userId,
            comment: parsed.data.comment,
          },
          tx,
        );
        if (!updated) {
          throw new NotFoundError('Creative set not found');
        }

        const nextVersion = await deps.creativesRepository.createSetWithItems(
          scope,
          {
            campaignId: input.campaignId,
            version: set.version + 1,
            status: 'staff_review',
            items: set.creatives.map((creative) => ({
              placement: creative.placement,
              imageSrc: creative.imageSrc,
              imageAlt: creative.imageAlt,
              primaryText: creative.primaryText,
              headline: creative.headline,
              callToAction: creative.callToAction,
              textAlign: creative.textAlign,
              scrim: creative.scrim,
            })),
          },
          tx,
        );

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'user',
            action: 'creative_set.request_changes',
            outcome: 'success',
            targetType: 'creative_set',
            targetId: set.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId, nextVersionId: nextVersion.id },
          },
          tx,
        );

        return {
          creativeSet: toCreativeSetDto(updated),
          nextVersion: toCreativeSetDto(nextVersion),
        };
      });
    },

    async getBoard(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:read',
          tx,
        );
        assertStaff(scope);
        const board = await deps.creativeBoardRepository.getBoard(scope, tx);
        return toBoardResponse(board);
      });
    },

    async createBoardAsset(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await assertValidOwnedImageSrc(scope, input.imageSrc, tx);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const asset = await deps.creativeBoardRepository.createAsset(
          scope,
          {
            kind: input.kind,
            label: input.label.trim(),
            imageSrc: input.imageSrc,
            tag: input.tag,
          },
          tx,
        );
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.asset_create',
            outcome: 'success',
            targetType: 'creative_board_asset',
            targetId: asset.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId, kind: input.kind },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async deleteBoardAsset(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const deleted = await deps.creativeBoardRepository.deleteAssetAndDependentIdeas(
          scope,
          input.assetId,
          tx,
        );
        if (!deleted) {
          throw new NotFoundError('Asset not found');
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.asset_delete',
            outcome: 'success',
            targetType: 'creative_board_asset',
            targetId: input.assetId,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async createBoardIdea(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        await requireIdeaAssets(scope, input.productAssetId, input.backgroundAssetId, tx);
        const idea = await deps.creativeBoardRepository.createIdea(
          scope,
          {
            name: input.name.trim(),
            productAssetId: input.productAssetId,
            backgroundAssetId: input.backgroundAssetId,
            description: input.description.trim(),
          },
          tx,
        );
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.idea_create',
            outcome: 'success',
            targetType: 'creative_board_idea',
            targetId: idea.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async updateBoardIdea(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        const existing = await deps.creativeBoardRepository.findIdeaById(scope, input.ideaId, tx);
        if (!existing) {
          throw new NotFoundError('Idea not found');
        }
        const productAssetId = input.productAssetId ?? existing.productAssetId;
        const backgroundAssetId = input.backgroundAssetId ?? existing.backgroundAssetId;
        await requireIdeaAssets(scope, productAssetId, backgroundAssetId, tx);
        await deps.creativeBoardRepository.updateIdea(
          scope,
          {
            ideaId: existing.id,
            name: (input.name ?? existing.name).trim(),
            productAssetId,
            backgroundAssetId,
            description: (input.description ?? existing.description).trim(),
          },
          tx,
        );
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.idea_update',
            outcome: 'success',
            targetType: 'creative_board_idea',
            targetId: existing.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async deleteBoardIdea(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        const deleted = await deps.creativeBoardRepository.deleteIdea(scope, input.ideaId, tx);
        if (!deleted) {
          throw new NotFoundError('Idea not found');
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.idea_delete',
            outcome: 'success',
            targetType: 'creative_board_idea',
            targetId: input.ideaId,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async reorderBoardIdeas(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const board = await deps.creativeBoardRepository.getBoard(scope, tx);
        assertExactPermutation(
          board.ideas.map((idea) => idea.id),
          input.orderedIds,
        );
        await deps.creativeBoardRepository.reorderIdeas(scope, input.orderedIds, tx);
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async selectFinalIdea(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        // Serialize concurrent select-final requests for this org so the partial unique index stays happy.
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const selected = await deps.creativeBoardRepository.selectFinalIdea(
          scope,
          input.ideaId,
          tx,
        );
        if (!selected) {
          throw new NotFoundError('Idea not found');
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.idea_select_final',
            outcome: 'success',
            targetType: 'creative_board_idea',
            targetId: selected.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async createBoardFolder(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const folder = await deps.creativeBoardRepository.createFolder(
          scope,
          input.name.trim(),
          tx,
        );
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.folder_create',
            outcome: 'success',
            targetType: 'creative_board_folder',
            targetId: folder.id,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async renameBoardFolder(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        const updated = await deps.creativeBoardRepository.renameFolder(
          scope,
          input.folderId,
          input.name.trim(),
          tx,
        );
        if (!updated) {
          throw new NotFoundError('Folder not found');
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.folder_rename',
            outcome: 'success',
            targetType: 'creative_board_folder',
            targetId: input.folderId,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async deleteBoardFolder(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        const deleted = await deps.creativeBoardRepository.deleteFolder(scope, input.folderId, tx);
        if (!deleted) {
          throw new NotFoundError('Folder not found');
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.folder_delete',
            outcome: 'success',
            targetType: 'creative_board_folder',
            targetId: input.folderId,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async reorderBoardFolders(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const board = await deps.creativeBoardRepository.getBoard(scope, tx);
        assertExactPermutation(
          board.folders.map((folder) => folder.id),
          input.orderedIds,
        );
        await deps.creativeBoardRepository.reorderFolders(scope, input.orderedIds, tx);
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async saveBoardFolderContents(input) {
      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(scope);
        for (const item of input.products) {
          await assertValidOwnedImageSrc(scope, item.imageSrc, tx);
        }
        for (const item of input.backgrounds) {
          await assertValidOwnedImageSrc(scope, item.imageSrc, tx);
        }
        await deps.creativeBoardRepository.lockOrganisation(scope, tx);
        const updated = await deps.creativeBoardRepository.replaceFolderContents(
          scope,
          {
            folderId: input.folderId,
            name: input.name !== undefined ? input.name.trim() : undefined,
            products: input.products.map((item) => ({ ...item, label: item.label.trim() })),
            backgrounds: input.backgrounds.map((item) => ({ ...item, label: item.label.trim() })),
            textFiles: input.textFiles.map((file) => ({ ...file, name: file.name.trim() })),
          },
          tx,
        );
        if (!updated) {
          throw new NotFoundError('Folder not found');
        }
        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: 'admin',
            action: 'creative_board.folder_save_contents',
            outcome: 'success',
            targetType: 'creative_board_folder',
            targetId: input.folderId,
            requestId: input.requestId,
            metadata: { organisationId: scope.organisationId },
          },
          tx,
        );
        return toBoardResponse(await deps.creativeBoardRepository.getBoard(scope, tx));
      });
    },

    async uploadMedia(input) {
      const scope = await deps.unitOfWork.runInTransaction(async (tx) => {
        const authorized = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:write',
          tx,
        );
        assertStaff(authorized);
        return authorized;
      });

      if (input.bytes.byteLength === 0) {
        throw new ValidationError('Uploaded image file is empty.');
      }
      if (input.bytes.byteLength > CREATIVE_MEDIA_MAX_BYTES) {
        throw new PayloadTooLargeError('Image must be 4 MB or smaller.');
      }

      const detected = detectImageFormat(input.bytes);
      if (!detected) {
        throw new ValidationError('Only valid JPEG, PNG, and WebP images are allowed.');
      }

      const mediaId = generateId();
      const storageKey = buildCreativeMediaStorageKey(
        scope.organisationId,
        mediaId,
        detected.extension,
      );

      // Write bytes to object storage BEFORE inserting the DB row so storage failures never leave
      // an orphan row pointing at a missing object.
      try {
        await deps.objectStorage.putObject({
          key: storageKey,
          body: input.bytes,
          contentType: detected.contentType,
        });
      } catch (error) {
        if (error instanceof ServiceUnavailableError) {
          throw error;
        }
        throw new ServiceUnavailableError('Image storage is temporarily unavailable.', error);
      }

      try {
        const record = await deps.unitOfWork.runInTransaction(async (tx) => {
          const created = await deps.creativeMediaRepository.create(
            scope,
            {
              id: mediaId,
              uploadedByUserId: input.actor.userId,
              storageKey,
              contentType: detected.contentType,
              sizeBytes: input.bytes.byteLength,
            },
            tx,
          );
          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType: 'admin',
              action: 'creative_media.upload',
              outcome: 'success',
              targetType: 'creative_media',
              targetId: created.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                contentType: detected.contentType,
                sizeBytes: input.bytes.byteLength,
              },
            },
            tx,
          );
          return created;
        });

        return { media: toUploadedMediaDto(record) };
      } catch (error) {
        await deps.objectStorage.deleteObject(storageKey).catch(() => undefined);
        throw error;
      }
    },

    async getMedia(input) {
      const record = await deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:creatives:read',
          tx,
        );
        return deps.creativeMediaRepository.findById(scope, input.mediaId, tx);
      });
      if (!record) {
        throw new NotFoundError('Image not found');
      }

      let body: Uint8Array | null;
      try {
        body = await deps.objectStorage.getObject(record.storageKey);
      } catch (error) {
        if (error instanceof ServiceUnavailableError) {
          throw error;
        }
        throw new ServiceUnavailableError('Image storage is temporarily unavailable.', error);
      }
      if (!body) {
        throw new NotFoundError('Image not found');
      }
      return { contentType: record.contentType, body };
    },
  };
}
