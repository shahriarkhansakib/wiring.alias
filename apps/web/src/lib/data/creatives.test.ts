import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCheckpoint } from './checkpoints';
import { approveCreatives, generateCreatives, getCreativeSet, listStudioQueue } from './creatives';
import { getCurrentRun } from './runs';
import { signIn } from './session';
import { FARZANA, NUSRAT, startAt, startWith, TANVIR, withRunsAt } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';
const runId = async () => (await getCurrentRun(KANCHAN))?.id ?? '';

describe('creative sets', () => {
  describe('happy paths', () => {
    it('staff generate four creatives (two Feed, two Story) in staff_review', async () => {
      await startAt('plan_approved', TANVIR);
      await generateCreatives({ runId: await runId() });
      const set = await getCreativeSet(await runId());
      expect(set?.status).toBe('staff_review');
      expect(set?.creatives.map((c) => c.placement)).toEqual(['feed', 'feed', 'story', 'story']);
      expect(set?.creatives.every((c) => c.imageSrc.startsWith('/demo/'))).toBe(true);
    });

    it('the client approves all; the run moves on to publishing (D9: Connect Meta next)', async () => {
      await startAt('creatives_in_client_review', FARZANA);
      await approveCreatives({ runId: await runId(), side: 'client' });
      expect((await getCreativeSet(await runId()))?.status).toBe('approved');
      expect((await getCurrentRun(KANCHAN))?.stage).toBe('publishing');
    });
  });

  describe('edge cases', () => {
    it('creative ids are unique within the set', async () => {
      await startAt('creatives_in_client_review', FARZANA);
      const ids = (await getCreativeSet(await runId()))?.creatives.map((c) => c.id) ?? [];
      expect(new Set(ids).size).toBe(4);
    });

    it('a client sees no creatives while they are in staff review (Q1)', async () => {
      await startAt('plan_approved', TANVIR);
      await generateCreatives({ runId: await runId() });
      await signIn({ email: FARZANA });
      expect(await getCreativeSet(await runId())).toBeNull();
    });
  });

  describe('error cases', () => {
    it('generating before the plan is approved is invalid_transition', async () => {
      await startAt('plan_in_client_review', TANVIR);
      await expect(generateCreatives({ runId: await runId() })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('generating twice is invalid_transition', async () => {
      await startAt('creatives_in_client_review', TANVIR);
      await expect(generateCreatives({ runId: await runId() })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('approving all twice is invalid_transition', async () => {
      await startAt('creatives_approved', FARZANA);
      await expect(
        approveCreatives({ runId: await runId(), side: 'client' }),
      ).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });
  });
});

describe('listStudioQueue (the creative studio)', () => {
  describe('happy paths', () => {
    it('an approved plan waits for creatives, then shows the set staff generated', async () => {
      await startAt('plan_approved', TANVIR);
      const [waiting] = await listStudioQueue();
      expect(waiting).toMatchObject({
        organisation: { id: KANCHAN },
        plan: { status: 'approved' },
        creativeSet: null,
      });
      await generateCreatives({ runId: await runId() });
      const [generated] = await listStudioQueue();
      expect(generated?.creativeSet).toMatchObject({ version: 1, status: 'staff_review' });
      expect(generated?.creativeSet?.creatives).toHaveLength(4);
    });
  });

  describe('edge cases', () => {
    it('is empty before any plan is approved, and again once the client approves the creatives', async () => {
      await startAt('plan_in_client_review', TANVIR);
      expect(await listStudioQueue()).toEqual([]);
      await startAt('creatives_approved', TANVIR);
      expect(await listStudioQueue()).toEqual([]);
    });

    it('keeps a set in client_review in the queue (waiting for the client)', async () => {
      await startAt('creatives_in_client_review', NUSRAT);
      const queue = await listStudioQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0]?.creativeSet?.status).toBe('client_review');
    });

    it('an operator sees only assigned clients; the admin sees every client (D2)', async () => {
      // Shapla Weaves (assigned to nobody) with its run back at the creatives stage.
      const state = withRunsAt(buildCheckpoint('plan_approved'), 'org-shapla-weaves', 'creatives');
      await startWith(state, TANVIR);
      expect((await listStudioQueue()).map((item) => item.organisation.id)).toEqual([KANCHAN]);
      await startWith(state, NUSRAT);
      expect((await listStudioQueue()).map((item) => item.organisation.id).sort()).toEqual([
        KANCHAN,
        'org-shapla-weaves',
      ]);
    });
  });

  describe('error cases', () => {
    it('a client is forbidden', async () => {
      await startAt('plan_approved', FARZANA);
      await expect(listStudioQueue()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('nobody signed in is not_signed_in', async () => {
      await startAt('plan_approved', null);
      await expect(listStudioQueue()).rejects.toMatchObject({ code: 'not_signed_in' });
    });
  });
});
