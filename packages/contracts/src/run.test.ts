import { describe, expect, it } from 'vitest';
import { CAMPAIGN_STEPS, mapRunStageToStep, RUN_STAGE_TO_STEP, RunStageSchema } from './run.js';

describe('run stages', () => {
  describe('happy paths', () => {
    it('maps every RunStage to one of the four campaign steps', () => {
      expect(CAMPAIGN_STEPS).toEqual(['brief', 'budget', 'creatives', 'live']);
      expect(mapRunStageToStep('intake')).toBe('brief');
      expect(mapRunStageToStep('brief')).toBe('brief');
      expect(mapRunStageToStep('plan')).toBe('budget');
      expect(mapRunStageToStep('creatives')).toBe('creatives');
      expect(mapRunStageToStep('publishing')).toBe('live');
      expect(mapRunStageToStep('live')).toBe('live');
      expect(mapRunStageToStep('results')).toBe('live');
      expect(Object.keys(RUN_STAGE_TO_STEP)).toEqual(RunStageSchema.options);
    });
  });

  describe('edge cases', () => {
    it('lists the seven stages in journey order', () => {
      expect(RunStageSchema.options).toEqual([
        'intake',
        'brief',
        'plan',
        'creatives',
        'publishing',
        'live',
        'results',
      ]);
    });
  });

  describe('error cases', () => {
    it('rejects an unknown stage', () => {
      expect(RunStageSchema.safeParse('done').success).toBe(false);
    });
  });
});
