import { z } from 'zod';

/**
 * Where on Meta the money goes. `stories` covers Facebook and Instagram Stories together. The
 * screens translate the label from `messages/en.json`.
 */
export const PlacementSchema = z
  .enum(['facebook_feed', 'instagram_feed', 'stories'])
  .describe('Meta placement');
export type Placement = z.infer<typeof PlacementSchema>;
