import { afterEach, describe, expect, it, vi } from 'vitest';
import { approveCreatives, generateCreatives, getCreativeSet } from './creatives';
import { getCurrentRun } from './runs';
import { signIn } from './session';
import { FARZANA, startAt, TANVIR } from './test-support';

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
