import { z } from 'zod';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';

/** Where a Product or Background image on the campaign creative board came from. */
export const BoardAssetTagSchema = z
  .enum(['taken_from_brief', 'added_by_us', 'created_by_agents'])
  .describe('Source tag shown under each Product or Background image');
export type BoardAssetTag = z.infer<typeof BoardAssetTagSchema>;

export const BoardAssetKindSchema = z.enum(['product', 'background']);
export type BoardAssetKind = z.infer<typeof BoardAssetKindSchema>;

export const BoardAssetSchema = z.object({
  id: EntityIdSchema,
  kind: BoardAssetKindSchema,
  label: NonBlankTextSchema,
  imageSrc: z.string().regex(/^\/demo\/(?:board\/)?[a-z0-9-]+\.(?:svg|png|jpg)$/),
  tag: BoardAssetTagSchema,
});
export type BoardAsset = z.infer<typeof BoardAssetSchema>;

export const BoardProjectSchema = z.object({
  id: EntityIdSchema,
  name: NonBlankTextSchema,
  productId: EntityIdSchema,
  backgroundId: EntityIdSchema,
  description: z.string().trim(),
});
export type BoardProject = z.infer<typeof BoardProjectSchema>;

export const BoardTextFileSchema = z.object({
  id: EntityIdSchema,
  name: NonBlankTextSchema,
  content: z.string(),
});
export type BoardTextFile = z.infer<typeof BoardTextFileSchema>;

export const BoardFolderSchema = z.object({
  id: EntityIdSchema,
  name: NonBlankTextSchema,
  products: z.array(BoardAssetSchema).default([]),
  backgrounds: z.array(BoardAssetSchema).default([]),
  textFiles: z.array(BoardTextFileSchema).default([]),
});
export type BoardFolder = z.infer<typeof BoardFolderSchema>;

export const CreativeBoardStateSchema = z.object({
  products: z.array(BoardAssetSchema),
  backgrounds: z.array(BoardAssetSchema),
  projects: z.array(BoardProjectSchema),
  folders: z.array(BoardFolderSchema).default([]),
  selectedProjectId: EntityIdSchema.nullable().optional(),
});
export type CreativeBoardState = z.infer<typeof CreativeBoardStateSchema>;
