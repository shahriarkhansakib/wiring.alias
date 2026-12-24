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
} from '@alias/contracts';

export type CreativeVisibility = 'all' | 'client_visible';

export const CLIENT_VISIBLE_CREATIVE_STATUSES: readonly ApprovalStatus[] = [
  'client_review',
  'changes_requested',
  'approved',
];

export function isClientVisibleCreativeStatus(status: ApprovalStatus): boolean {
  return CLIENT_VISIBLE_CREATIVE_STATUSES.includes(status);
}

export interface CreativeTemplate {
  placement: CreativePlacement;
  imageSrc: string;
  imageAlt: string;
  primaryText: string;
  headline: string;
  callToAction: CallToAction;
  textAlign: CreativeTextAlign;
  scrim: boolean;
}

export interface CreativeQueueItemRecord {
  organisation: {
    id: string;
    name: string;
  };
  campaign: {
    id: string;
    number: number;
    name: string;
    stage: 'intake' | 'brief' | 'plan' | 'creatives' | 'publishing' | 'live' | 'results';
    startedAt: Date;
  };
  creativeSet: {
    id: string;
    version: number;
    status: ApprovalStatus;
    creativeCount: number;
    updatedAt: Date;
  } | null;
}

export interface CreativeRecord {
  id: string;
  organisationId: string;
  creativeSetId: string;
  position: number;
  placement: CreativePlacement;
  imageSrc: string;
  imageAlt: string;
  primaryText: string;
  headline: string;
  callToAction: CallToAction;
  textAlign: CreativeTextAlign;
  scrim: boolean;
  variantIndex: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreativeSetApprovalRecord {
  id: string;
  organisationId: string;
  creativeSetId: string;
  side: ApprovalSide;
  decision: CreativeSetDecision;
  decidedById: string;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreativeSetRecord {
  id: string;
  organisationId: string;
  campaignId: string;
  version: number;
  status: ApprovalStatus;
  approvals: CreativeSetApprovalRecord[];
  creatives: CreativeRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardAssetRecord {
  id: string;
  organisationId: string;
  kind: BoardAssetKind;
  label: string;
  imageSrc: string;
  tag: BoardAssetTag;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardIdeaRecord {
  id: string;
  organisationId: string;
  name: string;
  productAssetId: string;
  backgroundAssetId: string;
  description: string;
  position: number;
  isSelectedFinal: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardFolderTextFileRecord {
  id: string;
  organisationId: string;
  folderId: string;
  name: string;
  content: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardFolderRecord {
  id: string;
  organisationId: string;
  name: string;
  position: number;
  products: BoardAssetRecord[];
  backgrounds: BoardAssetRecord[];
  textFiles: BoardFolderTextFileRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreativeBoardRecord {
  products: BoardAssetRecord[];
  backgrounds: BoardAssetRecord[];
  ideas: BoardIdeaRecord[];
  folders: BoardFolderRecord[];
  selectedIdeaId: string | null;
}

export interface CreativeMediaRecord {
  id: string;
  organisationId: string;
  uploadedByUserId: string;
  storageKey: string;
  contentType: CreativeMediaContentType;
  sizeBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export function isStaffInternallyApproved(
  approvals: readonly CreativeSetApprovalRecord[],
): boolean {
  return approvals.some(
    (entry) => entry.side === 'staff' && entry.decision === 'internal_approved',
  );
}
