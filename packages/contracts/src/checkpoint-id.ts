import { z } from 'zod';

/**
 * The named demo states along the story of run 1 at Kanchan Bake House, in story order (see
 * "Demo checkpoints" in docs/screen-map.md). Each is the `start` fixtures plus the first steps of
 * the story script.
 */
export const CheckpointIdSchema = z
  .enum([
    'start',
    'intake_in_progress',
    'brief_in_staff_review',
    'brief_in_client_review',
    'brief_approved',
    'plan_in_client_review',
    'plan_approved',
    'creatives_in_client_review',
    'creatives_approved',
    'meta_connected',
    'results_in',
  ])
  .describe('A named demo state along the story');
export type CheckpointId = z.infer<typeof CheckpointIdSchema>;
