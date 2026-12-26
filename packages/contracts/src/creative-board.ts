import { z } from 'zod';

/** Where a Product or Background image on the campaign creative board came from. */
export const BoardAssetTagSchema = z
  .enum(['taken_from_brief', 'added_by_us', 'created_by_agents'])
  .describe('Source tag shown under each Product or Background image');
export type BoardAssetTag = z.infer<typeof BoardAssetTagSchema>;

export const BoardAssetKindSchema = z.enum(['product', 'background']);
export type BoardAssetKind = z.infer<typeof BoardAssetKindSchema>;
