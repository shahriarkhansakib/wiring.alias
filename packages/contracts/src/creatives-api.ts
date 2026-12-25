import { z } from 'zod';
import { ApprovalSideSchema } from './approval-record.js';
import { ApprovalStatusSchema } from './approval-status.js';
import {
  CallToActionSchema,
  CreativePlacementSchema,
  CreativeTextAlignSchema,
} from './creative.js';
import { BoardAssetKindSchema, BoardAssetTagSchema } from './creative-board.js';
import { IsoDateTimeSchema } from './ids-and-times.js';
import { createPaginatedResponseSchema, StaffQueueQuerySchema } from './pagination.js';
import { RunStageSchema } from './run.js';

export const CREATIVE_TEXT_MAX_LENGTH = 2000;
export const CREATIVE_HEADLINE_MAX_LENGTH = 200;
export const CREATIVE_ALT_MAX_LENGTH = 500;
export const CREATIVE_COMMENT_MAX_LENGTH = 2000;
export const BOARD_LABEL_MAX_LENGTH = 200;
export const BOARD_DESCRIPTION_MAX_LENGTH = 2000;
export const BOARD_TEXT_FILE_CONTENT_MAX_LENGTH = 20_000;
export const IMAGE_SRC_MAX_LENGTH = 2048;
/** 4 MiB max file size — leaves headroom below Vercel Functions' 4.5 MB request body limit. */
export const CREATIVE_MEDIA_MAX_BYTES = 4 * 1024 * 1024;
/** Hard ceiling on raw multipart upload request body before buffering in memory. */
export const CREATIVE_MEDIA_MAX_REQUEST_BYTES = CREATIVE_MEDIA_MAX_BYTES + 64 * 1024;

export const CreativeMediaContentTypeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
export type CreativeMediaContentType = z.infer<typeof CreativeMediaContentTypeSchema>;

const APP_SERVED_DEMO_IMAGE_REGEX = /^\/demo\/(?:board\/)?[a-z0-9-]+\.(?:svg|png|jpg)$/;
const APP_SERVED_MEDIA_IMAGE_REGEX =
  /^\/api\/v1\/organisations\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const HttpsUrlSchema = z.url({ protocol: /^https$/ });

export function buildCreativeMediaUrl(organisationId: string, mediaId: string): string {
  return `/api/v1/organisations/${organisationId}/media/${mediaId}`;
}

export function parseCreativeMediaPath(
  value: string,
): { organisationId: string; mediaId: string } | null {
  const match = APP_SERVED_MEDIA_IMAGE_REGEX.exec(value);
  if (!match) return null;
  const organisationId = match[1];
  const mediaId = match[2];
  if (!organisationId || !mediaId) return null;
  return { organisationId: organisationId.toLowerCase(), mediaId: mediaId.toLowerCase() };
}

/**
 * Validates that an image source is safe to render in `<img src>`:
 * - Either an app-served static asset under `/demo/` (or `/demo/board/`), with no traversal;
 * - Or an API-served uploaded creative media path `/api/v1/organisations/<uuid>/media/<uuid>`;
 * - Or a valid `https:` URL.
 * Rejects `javascript:`, `data:`, `blob:`, `http:`, protocol-relative `//`, and anything else.
 */
export function isSafeImageSrc(value: string): boolean {
  if (value.length === 0 || value.length > IMAGE_SRC_MAX_LENGTH) return false;
  if (/\s/.test(value)) return false;
  if (value.startsWith('/')) {
    return APP_SERVED_DEMO_IMAGE_REGEX.test(value) || APP_SERVED_MEDIA_IMAGE_REGEX.test(value);
  }
  return HttpsUrlSchema.safeParse(value).success;
}

export const SafeImageSrcSchema = z
  .string()
  .trim()
  .min(1)
  .max(IMAGE_SRC_MAX_LENGTH)
  .refine(isSafeImageSrc, {
    message:
      'Image URL must be an https:// URL, an app-served /demo/ path, or an uploaded media path',
  });

export const CreativeSetDecisionSchema = z.enum([
  'internal_approved',
  'approved',
  'changes_requested',
]);
export type CreativeSetDecision = z.infer<typeof CreativeSetDecisionSchema>;

export const CreativeSetApprovalDtoSchema = z.object({
  id: z.uuid(),
  side: ApprovalSideSchema,
  decision: CreativeSetDecisionSchema,
  decidedById: z.uuid(),
  comment: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
});
export type CreativeSetApprovalDto = z.infer<typeof CreativeSetApprovalDtoSchema>;

export const CreativeItemDtoSchema = z.object({
  id: z.uuid(),
  placement: CreativePlacementSchema,
  imageSrc: SafeImageSrcSchema,
  imageAlt: z.string().trim().min(1).max(CREATIVE_ALT_MAX_LENGTH),
  primaryText: z.string().trim().min(1).max(CREATIVE_TEXT_MAX_LENGTH),
  headline: z.string().trim().min(1).max(CREATIVE_HEADLINE_MAX_LENGTH),
  callToAction: CallToActionSchema,
  textAlign: CreativeTextAlignSchema,
  scrim: z.boolean(),
  position: z.int().nonnegative(),
  variantIndex: z.int().nonnegative(),
});
export type CreativeItemDto = z.infer<typeof CreativeItemDtoSchema>;

export const CreativeSetDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  campaignId: z.uuid(),
  version: z.int().positive(),
  status: ApprovalStatusSchema,
  approvals: z.array(CreativeSetApprovalDtoSchema),
  creatives: z.array(CreativeItemDtoSchema).min(1),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CreativeSetDto = z.infer<typeof CreativeSetDtoSchema>;

export const CreativeOrganisationParamsSchema = z.object({
  id: z.uuid(),
});
export const CreativeMediaParamsSchema = z.object({
  id: z.uuid(),
  mediaId: z.uuid(),
});
export const UploadedMediaDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  url: SafeImageSrcSchema,
  contentType: CreativeMediaContentTypeSchema,
  sizeBytes: z.int().positive().max(CREATIVE_MEDIA_MAX_BYTES),
  createdAt: IsoDateTimeSchema,
});
export type UploadedMediaDto = z.infer<typeof UploadedMediaDtoSchema>;
export const UploadMediaResponseSchema = z.object({
  media: UploadedMediaDtoSchema,
});
export type UploadMediaResponse = z.infer<typeof UploadMediaResponseSchema>;
export const CreativeCampaignParamsSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
});
export const CreativeSetParamsSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  setId: z.uuid(),
});
export const CreativeItemParamsSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  setId: z.uuid(),
  creativeId: z.uuid(),
});

export const UpdateCreativeItemRequestSchema = z
  .object({
    primaryText: z.string().trim().min(1).max(CREATIVE_TEXT_MAX_LENGTH),
    headline: z.string().trim().min(1).max(CREATIVE_HEADLINE_MAX_LENGTH),
    callToAction: CallToActionSchema,
    textAlign: CreativeTextAlignSchema.optional(),
    scrim: z.boolean().optional(),
    imageSrc: SafeImageSrcSchema.optional(),
    imageAlt: z.string().trim().min(1).max(CREATIVE_ALT_MAX_LENGTH).optional(),
  })
  .strict();
export type UpdateCreativeItemRequest = z.infer<typeof UpdateCreativeItemRequestSchema>;

export const RegenerateCreativeRequestSchema = z
  .object({
    feedback: z.string().trim().max(CREATIVE_COMMENT_MAX_LENGTH).optional(),
  })
  .strict();
export type RegenerateCreativeRequest = z.infer<typeof RegenerateCreativeRequestSchema>;

export const RequestCreativeSetChangesRequestSchema = z
  .object({
    comment: z
      .string()
      .trim()
      .min(1, 'Change request comment is required')
      .max(CREATIVE_COMMENT_MAX_LENGTH),
  })
  .strict();
export type RequestCreativeSetChangesRequest = z.infer<
  typeof RequestCreativeSetChangesRequestSchema
>;

export const CreativeSetResponseSchema = z.object({
  creativeSet: CreativeSetDtoSchema,
});
export type CreativeSetResponse = z.infer<typeof CreativeSetResponseSchema>;

export const ListCreativeSetsResponseSchema = z.object({
  items: z.array(CreativeSetDtoSchema),
  total: z.int().nonnegative(),
});
export type ListCreativeSetsResponse = z.infer<typeof ListCreativeSetsResponseSchema>;

export const RequestCreativeSetChangesResponseSchema = z.object({
  creativeSet: CreativeSetDtoSchema,
  nextVersion: CreativeSetDtoSchema,
});
export type RequestCreativeSetChangesResponse = z.infer<
  typeof RequestCreativeSetChangesResponseSchema
>;

// ── Creative Board API Schemas ──────────────────────────────────────────────────────────────

export const BoardAssetDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  kind: BoardAssetKindSchema,
  label: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
  imageSrc: SafeImageSrcSchema,
  tag: BoardAssetTagSchema,
  position: z.int().nonnegative(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type BoardAssetDto = z.infer<typeof BoardAssetDtoSchema>;

export const BoardIdeaDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
  productAssetId: z.uuid(),
  backgroundAssetId: z.uuid(),
  description: z.string().trim().max(BOARD_DESCRIPTION_MAX_LENGTH),
  position: z.int().nonnegative(),
  isSelectedFinal: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type BoardIdeaDto = z.infer<typeof BoardIdeaDtoSchema>;

export const BoardFolderTextFileDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  folderId: z.uuid(),
  name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
  content: z.string().max(BOARD_TEXT_FILE_CONTENT_MAX_LENGTH),
  position: z.int().nonnegative(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type BoardFolderTextFileDto = z.infer<typeof BoardFolderTextFileDtoSchema>;

export const BoardFolderDtoSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
  position: z.int().nonnegative(),
  products: z.array(BoardAssetDtoSchema),
  backgrounds: z.array(BoardAssetDtoSchema),
  textFiles: z.array(BoardFolderTextFileDtoSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type BoardFolderDto = z.infer<typeof BoardFolderDtoSchema>;

export const CreativeBoardResponseSchema = z.object({
  products: z.array(BoardAssetDtoSchema),
  backgrounds: z.array(BoardAssetDtoSchema),
  ideas: z.array(BoardIdeaDtoSchema),
  folders: z.array(BoardFolderDtoSchema),
  selectedIdeaId: z.uuid().nullable(),
});
export type CreativeBoardResponse = z.infer<typeof CreativeBoardResponseSchema>;

export const BoardAssetParamsSchema = z.object({
  id: z.uuid(),
  assetId: z.uuid(),
});
export const BoardIdeaParamsSchema = z.object({
  id: z.uuid(),
  ideaId: z.uuid(),
});
export const BoardFolderParamsSchema = z.object({
  id: z.uuid(),
  folderId: z.uuid(),
});

export const CreateBoardAssetRequestSchema = z
  .object({
    kind: BoardAssetKindSchema,
    label: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
    imageSrc: SafeImageSrcSchema,
    tag: BoardAssetTagSchema,
  })
  .strict();
export type CreateBoardAssetRequest = z.infer<typeof CreateBoardAssetRequestSchema>;

export const CreateBoardIdeaRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
    productAssetId: z.uuid(),
    backgroundAssetId: z.uuid(),
    description: z.string().trim().max(BOARD_DESCRIPTION_MAX_LENGTH).default(''),
  })
  .strict();
export type CreateBoardIdeaRequest = z.infer<typeof CreateBoardIdeaRequestSchema>;

export const UpdateBoardIdeaRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH).optional(),
    productAssetId: z.uuid().optional(),
    backgroundAssetId: z.uuid().optional(),
    description: z.string().trim().max(BOARD_DESCRIPTION_MAX_LENGTH).optional(),
  })
  .strict();
export type UpdateBoardIdeaRequest = z.infer<typeof UpdateBoardIdeaRequestSchema>;

export const ReorderIdsRequestSchema = z
  .object({
    orderedIds: z.array(z.uuid()),
  })
  .strict();
export type ReorderIdsRequest = z.infer<typeof ReorderIdsRequestSchema>;

export const CreateBoardFolderRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
  })
  .strict();
export type CreateBoardFolderRequest = z.infer<typeof CreateBoardFolderRequestSchema>;

export const RenameBoardFolderRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
  })
  .strict();
export type RenameBoardFolderRequest = z.infer<typeof RenameBoardFolderRequestSchema>;

export const FolderAssetInputSchema = z
  .object({
    label: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
    imageSrc: SafeImageSrcSchema,
    tag: BoardAssetTagSchema,
  })
  .strict();
export type FolderAssetInput = z.infer<typeof FolderAssetInputSchema>;

export const FolderTextFileInputSchema = z
  .object({
    name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH),
    content: z.string().max(BOARD_TEXT_FILE_CONTENT_MAX_LENGTH).default(''),
  })
  .strict();
export type FolderTextFileInput = z.infer<typeof FolderTextFileInputSchema>;

export const SaveBoardFolderContentsRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(BOARD_LABEL_MAX_LENGTH).optional(),
    products: z.array(FolderAssetInputSchema),
    backgrounds: z.array(FolderAssetInputSchema),
    textFiles: z.array(FolderTextFileInputSchema),
  })
  .strict();
export type SaveBoardFolderContentsRequest = z.infer<typeof SaveBoardFolderContentsRequestSchema>;

export const CreativeQueueOrganisationSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
});
export type CreativeQueueOrganisation = z.infer<typeof CreativeQueueOrganisationSchema>;

export const CreativeQueueCampaignSchema = z.object({
  id: z.uuid(),
  number: z.int().positive(),
  name: z.string().trim().min(1),
  stage: RunStageSchema,
  startedAt: IsoDateTimeSchema,
});
export type CreativeQueueCampaign = z.infer<typeof CreativeQueueCampaignSchema>;

export const CreativeQueueSetSummarySchema = z.object({
  id: z.uuid(),
  version: z.int().positive(),
  status: ApprovalStatusSchema,
  creativeCount: z.int().nonnegative(),
  updatedAt: IsoDateTimeSchema,
});
export type CreativeQueueSetSummary = z.infer<typeof CreativeQueueSetSummarySchema>;

export const CreativeQueueItemSchema = z.object({
  organisation: CreativeQueueOrganisationSchema,
  campaign: CreativeQueueCampaignSchema,
  creativeSet: CreativeQueueSetSummarySchema.nullable(),
});
export type CreativeQueueItem = z.infer<typeof CreativeQueueItemSchema>;

export const CreativeQueueQuerySchema = StaffQueueQuerySchema;
export type CreativeQueueQuery = z.infer<typeof CreativeQueueQuerySchema>;

export const CreativeQueueResponseSchema = createPaginatedResponseSchema(CreativeQueueItemSchema);
export type CreativeQueueResponse = z.infer<typeof CreativeQueueResponseSchema>;
