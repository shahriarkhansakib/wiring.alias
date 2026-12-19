import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_STEPS,
  mapRunStageToStep,
  RUN_STAGE_TO_STEP,
  RunSchema,
  RunStageSchema,
} from './run.js';

const run = {
  id: 'run-1',
  organisationId: 'org-kanchan-bake-house',
  number: 1,
  stage: 'brief',
  startedAt: '2026-11-01T10:20:00+06:00',
};

describe('RunSchema', () => {
  describe('happy paths', () => {
    it('accepts a run at the brief stage', () => {
      expect(RunSchema.parse(run)).toEqual(run);
    });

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

    it('accepts a later run number', () => {
      expect(RunSchema.safeParse({ ...run, number: 12 }).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['run number 0', { ...run, number: 0 }],
      ['a fractional run number', { ...run, number: 1.5 }],
      ['an unknown stage', { ...run, stage: 'done' }],
      ['a start time without an offset', { ...run, startedAt: '2026-11-01T10:20:00' }],
      ['no organisation', { ...run, organisationId: undefined }],
    ])('rejects %s', (_label, value) => {
      expect(RunSchema.safeParse(value).success).toBe(false);
    });
  });
});
