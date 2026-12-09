import { z } from 'zod';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';

/** The frame a creative is made for: a square Feed post or a tall Story. */
export const CreativePlacementSchema = z
  .enum(['feed', 'story'])
  .describe('feed: 1:1 post; story: 9:16 full screen');
export type CreativePlacement = z.infer<typeof CreativePlacementSchema>;

/** The button on the ad. Screens translate the label from `messages/en.json`. */
export const CallToActionSchema = z
  .enum(['send_message', 'order_now', 'learn_more'])
  .describe('Meta call-to-action button');
export type CallToAction = z.infer<typeof CallToActionSchema>;

/** Horizontal alignment for the ad copy block. */
export const CreativeTextAlignSchema = z
  .enum(['left', 'center', 'right'])
  .describe('Horizontal alignment of the creative copy');
export type CreativeTextAlign = z.infer<typeof CreativeTextAlignSchema>;

/**
 * One ad: an image and its copy. Images are local SVG illustrations (Q4), served from
 * `apps/web/public/demo/`, so `imageSrc` is a root-relative path.
 */
export const CreativeSchema = z.object({
  id: EntityIdSchema,
  placement: CreativePlacementSchema,
  imageSrc: z
    .string()
    .regex(/^\/demo\/[a-z0-9-]+\.svg$/, 'A local SVG under /demo/')
    .describe('Root-relative path to a local SVG, for example /demo/cake-feed.svg'),
  imageAlt: NonBlankTextSchema.describe('What the image shows, for screen readers'),
  primaryText: NonBlankTextSchema.describe('The text above the image'),
  headline: NonBlankTextSchema,
  callToAction: CallToActionSchema,
  textAlign: CreativeTextAlignSchema.optional().describe(
    'Optional copy alignment; defaults to left',
  ),
  scrim: z.boolean().optional().describe('Whether to show a bottom gradient scrim over the image'),
});
export type Creative = z.infer<typeof CreativeSchema>;
