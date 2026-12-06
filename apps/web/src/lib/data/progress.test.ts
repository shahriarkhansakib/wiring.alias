import type { CheckpointId } from '@alias/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestBriefChanges } from './briefs';
import { buildCheckpoint } from './checkpoints';
import { getRunProgress, progressOf, type RunProgress } from './progress';
import { signOut } from './session';
import { FARZANA, RASHED, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';

/** Home's step and next action at each checkpoint (the plan's table on #11). */
const EXPECTED: Record<CheckpointId, Pick<RunProgress, 'step'> & { action: unknown }> = {
  start: { step: 'chat', action: { kind: 'no_conversation' } },
  intake_in_progress: { step: 'chat', action: { kind: 'no_conversation' } },
  brief_in_staff_review: { step: 'brief', action: { kind: 'preparing', output: 'brief' } },
  brief_in_client_review: {
    step: 'brief',
    action: { kind: 'review', output: 'brief', status: 'client_review' },
  },
  brief_approved: { step: 'plan', action: { kind: 'preparing', output: 'plan' } },
  plan_in_client_review: {
    step: 'plan',
    action: { kind: 'review', output: 'plan', status: 'client_review' },
  },
  plan_approved: { step: 'creatives', action: { kind: 'preparing', output: 'creatives' } },
  creatives_in_client_review: {
    step: 'creatives',
    action: { kind: 'review', output: 'creatives', status: 'client_review' },
  },
  creatives_approved: { step: 'connect_meta', action: { kind: 'connect_meta' } },
  meta_connected: { step: 'live', action: { kind: 'publishing' } },
  results_in: { step: 'results', action: { kind: 'results', campaignId: expect.any(String) } },
};

describe('run progress (Home)', () => {
  describe('happy paths', () => {
    for (const [checkpoint, expected] of Object.entries(EXPECTED)) {
      it(`at ${checkpoint}: step ${expected.step}`, () => {
        const progress = progressOf(buildCheckpoint(checkpoint as CheckpointId), KANCHAN);
        expect(progress.step).toBe(expected.step);
        expect(progress.nextAction).toEqual(expected.action);
      });
    }

    it('getRunProgress gives Farzana her current run', async () => {
      await startAt('brief_in_client_review', FARZANA);
      const progress = await getRunProgress(KANCHAN);
      expect(progress.runId).not.toBeNull();
      expect(progress.nextAction).toMatchObject({ kind: 'review', output: 'brief' });
    });
  });

  describe('edge cases', () => {
    it('an organisation with a conversation but no run: go to chat (Kanchan Catering)', async () => {
      await startAt('start', FARZANA);
      expect(await getRunProgress(CATERING)).toEqual({
        runId: null,
        step: 'chat',
        nextAction: { kind: 'chat' },
      });
    });

    it('after the client requests changes, v2 is being prepared', async () => {
      await startAt('brief_in_client_review', FARZANA);
      const before = await getRunProgress(KANCHAN);
      await requestBriefChanges({ runId: before.runId ?? '', comment: 'Add cookie boxes' });
      expect((await getRunProgress(KANCHAN)).nextAction).toEqual({
        kind: 'preparing',
        output: 'brief',
      });
    });

    it('a live campaign without results yet: step live, a link to the campaign', () => {
      const state = buildCheckpoint('results_in');
      const live = {
        ...state,
        runs: state.runs.map((run) =>
          run.organisationId === KANCHAN ? { ...run, stage: 'live' as const } : run,
        ),
      };
      expect(progressOf(live, KANCHAN)).toMatchObject({
        step: 'live',
        nextAction: { kind: 'live', campaignId: expect.any(String) },
      });
    });

    it('staff may read a client they are assigned to', async () => {
      await startAt('creatives_approved', TANVIR);
      expect((await getRunProgress(KANCHAN)).step).toBe('connect_meta');
    });
  });

  describe('error cases', () => {
    it("another client's organisation is forbidden", async () => {
      await startAt('results_in', FARZANA);
      await expect(getRunProgress(SHAPLA)).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('Rashed cannot read Kanchan Bake House', async () => {
      await startAt('results_in', RASHED);
      await expect(getRunProgress(KANCHAN)).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('signed out is not_signed_in', async () => {
      await startAt('results_in', FARZANA);
      await signOut();
      await expect(getRunProgress(KANCHAN)).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('an unknown organisation is not_found', async () => {
      await startAt('results_in', FARZANA);
      await expect(getRunProgress('org-nowhere')).rejects.toMatchObject({ code: 'not_found' });
    });
  });
});
