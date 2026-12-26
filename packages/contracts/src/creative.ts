import { z } from 'zod';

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
