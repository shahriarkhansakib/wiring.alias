import type {
  ApprovalSide,
  ApprovalStatus,
  BoardAssetKind,
  BoardAssetTag,
  CallToAction,
  CreativeMediaContentType,
  CreativeSetDecision,
  CreativeTextAlign,
  FolderAssetInput,
  FolderTextFileInput,
} from '@alias/contracts';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  BoardAssetRecord,
  BoardFolderRecord,
  BoardIdeaRecord,
  CreativeBoardRecord,
  CreativeMediaRecord,
  CreativeQueueItemRecord,
  CreativeRecord,
  CreativeSetRecord,
  CreativeTemplate,
} from './types.js';

export interface CreativesRepositoryPort {
  listSetsByCampaign(
    scope: OrganisationScope,
    campaignId: string,
    options: { clientVisibleOnly: boolean },
    tx?: TransactionContext,
  ): Promise<CreativeSetRecord[]>;

  findSetById(
    scope: OrganisationScope,
    campaignId: string,
    setId: string,
    tx?: TransactionContext,
  ): Promise<CreativeSetRecord | null>;

  findSetByIdForUpdate(
    scope: OrganisationScope,
    campaignId: string,
    setId: string,
    tx: TransactionContext,
  ): Promise<CreativeSetRecord | null>;

  createSetWithItems(
    scope: OrganisationScope,
    input: {
      campaignId: string;
      version: number;
      status: ApprovalStatus;
      items: readonly CreativeTemplate[];
    },
    tx: TransactionContext,
  ): Promise<CreativeSetRecord>;

  updateCreativeItem(
    scope: OrganisationScope,
    input: {
      creativeSetId: string;
      creativeId: string;
      primaryText: string;
      headline: string;
      callToAction: CallToAction;
      textAlign: CreativeTextAlign;
      scrim: boolean;
      imageSrc: string;
      imageAlt: string;
      variantIndex: number;
    },
    tx: TransactionContext,
  ): Promise<CreativeRecord | null>;

  updateSetStatusAndRecordApproval(
    scope: OrganisationScope,
    input: {
      creativeSetId: string;
      status: ApprovalStatus;
      side: ApprovalSide;
      decision: CreativeSetDecision;
      decidedById: string;
      comment: string | null;
    },
    tx: TransactionContext,
  ): Promise<CreativeSetRecord | null>;

  listCreativeQueue(
    organisationIds: readonly string[],
    query: { page: number; limit: number; waitingForStaff?: boolean },
    tx?: TransactionContext,
  ): Promise<{ items: CreativeQueueItemRecord[]; total: number }>;
}

export interface CreativeBoardRepositoryPort {
  getBoard(scope: OrganisationScope, tx?: TransactionContext): Promise<CreativeBoardRecord>;

  lockOrganisation(scope: OrganisationScope, tx: TransactionContext): Promise<void>;

  createAsset(
    scope: OrganisationScope,
    input: { kind: BoardAssetKind; label: string; imageSrc: string; tag: BoardAssetTag },
    tx: TransactionContext,
  ): Promise<BoardAssetRecord>;

  findAssetById(
    scope: OrganisationScope,
    assetId: string,
    tx?: TransactionContext,
  ): Promise<BoardAssetRecord | null>;

  deleteAssetAndDependentIdeas(
    scope: OrganisationScope,
    assetId: string,
    tx: TransactionContext,
  ): Promise<boolean>;

  createIdea(
    scope: OrganisationScope,
    input: {
      name: string;
      productAssetId: string;
      backgroundAssetId: string;
      description: string;
    },
    tx: TransactionContext,
  ): Promise<BoardIdeaRecord>;

  findIdeaById(
    scope: OrganisationScope,
    ideaId: string,
    tx?: TransactionContext,
  ): Promise<BoardIdeaRecord | null>;

  updateIdea(
    scope: OrganisationScope,
    input: {
      ideaId: string;
      name: string;
      productAssetId: string;
      backgroundAssetId: string;
      description: string;
    },
    tx: TransactionContext,
  ): Promise<BoardIdeaRecord | null>;

  deleteIdea(scope: OrganisationScope, ideaId: string, tx: TransactionContext): Promise<boolean>;

  reorderIdeas(
    scope: OrganisationScope,
    orderedIds: readonly string[],
    tx: TransactionContext,
  ): Promise<void>;

  selectFinalIdea(
    scope: OrganisationScope,
    ideaId: string,
    tx: TransactionContext,
  ): Promise<BoardIdeaRecord | null>;

  createFolder(
    scope: OrganisationScope,
    name: string,
    tx: TransactionContext,
  ): Promise<BoardFolderRecord>;

  findFolderById(
    scope: OrganisationScope,
    folderId: string,
    tx?: TransactionContext,
  ): Promise<BoardFolderRecord | null>;

  renameFolder(
    scope: OrganisationScope,
    folderId: string,
    name: string,
    tx: TransactionContext,
  ): Promise<BoardFolderRecord | null>;

  deleteFolder(
    scope: OrganisationScope,
    folderId: string,
    tx: TransactionContext,
  ): Promise<boolean>;

  reorderFolders(
    scope: OrganisationScope,
    orderedIds: readonly string[],
    tx: TransactionContext,
  ): Promise<void>;

  replaceFolderContents(
    scope: OrganisationScope,
    input: {
      folderId: string;
      name?: string;
      products: readonly FolderAssetInput[];
      backgrounds: readonly FolderAssetInput[];
      textFiles: readonly FolderTextFileInput[];
    },
    tx: TransactionContext,
  ): Promise<BoardFolderRecord | null>;
}

export interface ObjectStoragePort {
  putObject(input: {
    key: string;
    body: Uint8Array;
    contentType: CreativeMediaContentType;
  }): Promise<void>;

  getObject(key: string): Promise<Uint8Array | null>;

  deleteObject(key: string): Promise<void>;
}

export interface CreativeMediaRepositoryPort {
  create(
    scope: OrganisationScope,
    input: {
      id: string;
      uploadedByUserId: string;
      storageKey: string;
      contentType: CreativeMediaContentType;
      sizeBytes: number;
    },
    tx?: TransactionContext,
  ): Promise<CreativeMediaRecord>;

  findById(
    scope: OrganisationScope,
    mediaId: string,
    tx?: TransactionContext,
  ): Promise<CreativeMediaRecord | null>;
}
