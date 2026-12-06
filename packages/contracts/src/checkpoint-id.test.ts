import { describe, expect, it } from 'vitest';
import { CheckpointIdSchema } from './checkpoint-id.js';

describe('CheckpointIdSchema', () => {
  describe('happy paths', () => {
    it('accepts start and results_in', () => {
      expect(CheckpointIdSchema.parse('start')).toBe('start');
      expect(CheckpointIdSchema.parse('results_in')).toBe('results_in');
    });
  });

  describe('edge cases', () => {
    it('lists the eleven checkpoints of the screen map, in story order', () => {
      expect(CheckpointIdSchema.options).toEqual([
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
      ]);
    });
  });

  describe('error cases', () => {
    it.each(['', 'Start', 'brief-approved', 'campaign_live', null])('rejects %j', (value) => {
      expect(CheckpointIdSchema.safeParse(value).success).toBe(false);
    });
  });
});
