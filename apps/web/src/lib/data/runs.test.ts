import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBriefVersions, requestBriefChanges } from './briefs';
import { buildCheckpoint } from './checkpoints';
import { getCurrentRun, getRunLifecycle, runLifecycleOf } from './runs';
import { signIn } from './session';
import * as store from './store';
import { FARZANA, NUSRAT, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.restoreAllMocks();
});

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';

describe('getRunLifecycle (client run lifecycle overview)', () => {
  describe('happy paths', () => {
    it('at start, returns null for clients without a run and all 7 done stages for Shapla Weaves', async () => {
      await startAt('start', NUSRAT);
      expect(await getRunLifecycle(KANCHAN)).toBeNull();
      expect(await getRunLifecycle(CATERING)).toBeNull();

      const shapla = await getRunLifecycle(SHAPLA);
      expect(shapla).not.toBeNull();
      expect(shapla?.run.number).toBe(1);
      expect(shapla?.stages).toEqual([
        { stage: 'intake', status: 'done', conversationState: 'ai_handling' },
        { stage: 'brief', status: 'done', version: 1, approvalStatus: 'approved' },
        { stage: 'plan', status: 'done', version: 1, approvalStatus: 'approved' },
        { stage: 'creatives', status: 'done', version: 1, approvalStatus: 'approved' },
        { stage: 'publishing', status: 'done', metaStatus: 'connected' },
        {
          stage: 'live',
          status: 'done',
          campaignName: shapla?.stages[5]?.stage === 'live' ? shapla.stages[5].campaignName : null,
          campaignStatus: 'live',
        },
        { stage: 'results', status: 'done', hasInsight: true },
      ]);
    });

    it('for a run at the intake stage, marks intake as current and brief–results as pending', () => {
      const state = buildCheckpoint('start');
      const withIntakeRun = {
        ...state,
        runs: [
          ...state.runs,
          {
            id: 'run-catering-1',
            organisationId: CATERING,
            number: 1,
            stage: 'intake' as const,
            startedAt: '2026-11-10T10:00:00+06:00',
          },
        ],
      };
      const lifecycle = runLifecycleOf(withIntakeRun, CATERING);
      expect(lifecycle?.stages).toEqual([
        { stage: 'intake', status: 'current', conversationState: 'waiting_for_staff' },
        { stage: 'brief', status: 'pending', version: null, approvalStatus: null },
        { stage: 'plan', status: 'pending', version: null, approvalStatus: null },
        { stage: 'creatives', status: 'pending', version: null, approvalStatus: null },
        { stage: 'publishing', status: 'pending', metaStatus: 'not_connected' },
        { stage: 'live', status: 'pending', campaignName: null, campaignStatus: null },
        { stage: 'results', status: 'pending', hasInsight: false },
      ]);
    });

    it('at brief_in_staff_review, marks intake done, brief current (v1 staff_review), and plan–results pending', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const lifecycle = await getRunLifecycle(KANCHAN);
      expect(lifecycle?.stages[0]).toMatchObject({ stage: 'intake', status: 'done' });
      expect(lifecycle?.stages[1]).toEqual({
        stage: 'brief',
        status: 'current',
        version: 1,
        approvalStatus: 'staff_review',
      });
      expect(lifecycle?.stages.slice(2).every((stage) => stage.status === 'pending')).toBe(true);
    });

    it('at results_in, marks all 7 stages as done for Kanchan Bake House', async () => {
      await startAt('results_in', TANVIR);
      const lifecycle = await getRunLifecycle(KANCHAN);
      expect(lifecycle?.stages.every((stage) => stage.status === 'done')).toBe(true);
    });

    it('when a client has two runs (completed run 1 and newer run 2 at brief), returns run 2 lifecycle with brief = current', () => {
      const state = buildCheckpoint('results_in');
      const withSecondRun = {
        ...state,
        runs: [
          ...state.runs,
          {
            id: 'run-kanchan-2',
            organisationId: KANCHAN,
            number: 2,
            stage: 'brief' as const,
            startedAt: '2026-11-20T10:00:00+06:00',
          },
        ],
      };
      const lifecycle = runLifecycleOf(withSecondRun, KANCHAN);
      expect(lifecycle?.run.id).toBe('run-kanchan-2');
      expect(lifecycle?.run.number).toBe(2);
      expect(lifecycle?.stages[0]).toMatchObject({ stage: 'intake', status: 'done' });
      expect(lifecycle?.stages[1]).toEqual({
        stage: 'brief',
        status: 'current',
        version: null,
        approvalStatus: null,
      });
      expect(lifecycle?.stages.slice(2).every((stage) => stage.status === 'pending')).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('uses the latest version when multiple brief versions exist (v2 after changes_requested on v1)', async () => {
      await startAt('brief_in_client_review', FARZANA);
      const run = await getCurrentRun(KANCHAN);
      await requestBriefChanges({
        runId: run?.id ?? '',
        comment: 'Add cookie boxes for Eid gifts',
      });
      await signIn({ email: TANVIR });
      const versions = await getBriefVersions(run?.id ?? '');
      expect(versions).toHaveLength(2);

      const lifecycle = await getRunLifecycle(KANCHAN);
      expect(lifecycle?.stages[1]).toEqual({
        stage: 'brief',
        status: 'current',
        version: 2,
        approvalStatus: 'staff_review',
      });
    });
  });

  describe('error cases', () => {
    it('surfaces a readState failure and succeeds on a subsequent retry', async () => {
      await startAt('start', NUSRAT);
      const original = store.readState;
      const spy = vi.spyOn(store, 'readState').mockImplementationOnce(() => {
        throw new Error('storage read failed');
      });
      await expect(getRunLifecycle(SHAPLA)).rejects.toThrow('storage read failed');
      spy.mockImplementation(() => original());
      const lifecycle = await getRunLifecycle(SHAPLA);
      expect(lifecycle?.run.number).toBe(1);
    });

    it('an operator opening an unassigned client is forbidden', async () => {
      await startAt('start', TANVIR);
      await expect(getRunLifecycle(SHAPLA)).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('unknown organisation id throws not_found', async () => {
      await startAt('start', NUSRAT);
      await expect(getRunLifecycle('org-unknown')).rejects.toMatchObject({ code: 'not_found' });
    });

    it('nobody signed in throws not_signed_in', async () => {
      await startAt('start', null);
      await expect(getRunLifecycle(KANCHAN)).rejects.toMatchObject({ code: 'not_signed_in' });
    });
  });
});
