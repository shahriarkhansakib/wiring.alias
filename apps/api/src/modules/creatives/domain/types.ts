import type {
  ApprovalSide,
  ApprovalStatus,
  BoardAssetKind,
  BoardAssetTag,
  CallToAction,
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

/** Deterministic scripted creatives generated for v1 (no external LLM calls). */
export const SCRIPTED_CREATIVE_TEMPLATES: readonly CreativeTemplate[] = [
  {
    placement: 'feed',
    imageSrc: '/demo/kanchan-custom-cake-feed.svg',
    imageAlt: 'Illustration of a two-tier pink birthday cake with the words "Custom cakes".',
    primaryText:
      'Birthdays deserve a cake made just for them. Tell us the theme and we bake it at home, fresh, from ৳1,500.',
    headline: 'Custom cakes, delivered in Dhanmondi',
    callToAction: 'send_message',
    textAlign: 'left',
    scrim: false,
  },
  {
    placement: 'feed',
    imageSrc: '/demo/kanchan-cookie-box-feed.svg',
    imageAlt: 'Illustration of an open gift box of round cookies with the words "Eid cookie box".',
    primaryText:
      'Send something sweet this Eid. Our cookie boxes are baked fresh and delivered gift-wrapped.',
    headline: 'Eid cookie boxes for family and friends',
    callToAction: 'order_now',
    textAlign: 'left',
    scrim: false,
  },
  {
    placement: 'story',
    imageSrc: '/demo/kanchan-custom-cake-story.svg',
    imageAlt: 'Tall illustration of a birthday cake with candles and the words "Custom cakes".',
    primaryText: 'Your theme, our oven. Message us to order your custom cake.',
    headline: 'Order your custom cake',
    callToAction: 'send_message',
    textAlign: 'left',
    scrim: false,
  },
  {
    placement: 'story',
    imageSrc: '/demo/kanchan-cookie-box-story.svg',
    imageAlt: 'Tall illustration of a stack of cookie gift boxes with the words "Eid cookie box".',
    primaryText:
      'Eid gifts, sorted. Fresh cookie boxes delivered in Dhanmondi, Mohammadpur and Lalmatia.',
    headline: 'Eid cookie boxes',
    callToAction: 'send_message',
    textAlign: 'left',
    scrim: false,
  },
];

/** Deterministic alternate variants cycled when staff regenerate one creative. */
export const SCRIPTED_CREATIVE_VARIANTS: Record<CreativePlacement, readonly CreativeTemplate[]> = {
  feed: [
    SCRIPTED_CREATIVE_TEMPLATES[0] as CreativeTemplate,
    SCRIPTED_CREATIVE_TEMPLATES[1] as CreativeTemplate,
    {
      placement: 'feed',
      imageSrc: '/demo/kanchan-custom-cake-feed.svg',
      imageAlt: 'Illustration of a two-tier pink birthday cake with the words "Custom cakes".',
      primaryText:
        'Same-week custom birthday cakes from our home kitchen. Pick your flavours and message us to book.',
      headline: 'Book your custom cake today',
      callToAction: 'order_now',
      textAlign: 'left',
      scrim: false,
    },
  ],
  story: [
    SCRIPTED_CREATIVE_TEMPLATES[2] as CreativeTemplate,
    SCRIPTED_CREATIVE_TEMPLATES[3] as CreativeTemplate,
    {
      placement: 'story',
      imageSrc: '/demo/kanchan-cookie-box-story.svg',
      imageAlt:
        'Tall illustration of a stack of cookie gift boxes with the words "Eid cookie box".',
      primaryText:
        'Freshly baked Eid cookie gift boxes, ready for evening delivery across Dhanmondi.',
      headline: 'Order Eid gift boxes',
      callToAction: 'order_now',
      textAlign: 'left',
      scrim: false,
    },
  ],
};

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

export function isStaffInternallyApproved(
  approvals: readonly CreativeSetApprovalRecord[],
): boolean {
  return approvals.some(
    (entry) => entry.side === 'staff' && entry.decision === 'internal_approved',
  );
}
