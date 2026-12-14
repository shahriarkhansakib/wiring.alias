import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCheckpoint } from './checkpoints';
import {
  approveCreatives,
  generateCreatives,
  getCreativeSet,
  listStudioQueue,
  regenerateCreative,
  updateCreative,
} from './creatives';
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
      const before = await listStudioQueue();
      expect(before.map((item) => item.organisation.id)).toEqual(['org-gazipur-nursery', KANCHAN]);
      const waiting = before.find((item) => item.organisation.id === KANCHAN);
      expect(waiting).toMatchObject({
        organisation: { id: KANCHAN },
        plan: { status: 'approved' },
        creativeSet: null,
      });
      await generateCreatives({ runId: await runId() });
      const generated = (await listStudioQueue()).find((item) => item.organisation.id === KANCHAN);
      expect(generated?.creativeSet).toMatchObject({ version: 1, status: 'staff_review' });
      expect(generated?.creativeSet?.creatives).toHaveLength(4);
    });
  });

  describe('edge cases', () => {
    it('is empty before any plan is approved, and again once the client approves the creatives', async () => {
      for (const checkpoint of ['plan_in_client_review', 'creatives_approved'] as const) {
        const onlyStory = withRunsAt(buildCheckpoint(checkpoint), 'org-gazipur-nursery', 'live');
        await startWith(onlyStory, TANVIR);
        expect(await listStudioQueue()).toEqual([]);
      }
      await startAt('creatives_approved', TANVIR);
      expect((await listStudioQueue()).map((item) => item.organisation.id)).toEqual([
        'org-gazipur-nursery',
      ]);
    });

    it('keeps a set in client_review in the queue (waiting for the client)', async () => {
      await startAt('creatives_in_client_review', NUSRAT);
      const queue = await listStudioQueue();
      expect(queue.map((item) => item.organisation.id)).toEqual(['org-gazipur-nursery', KANCHAN]);
      expect(queue[0]?.creativeSet?.status).toBe('staff_review');
      expect(queue[1]?.creativeSet?.status).toBe('client_review');
    });

    it('an operator sees only assigned clients; the admin sees every client (D2)', async () => {
      // Shapla Weaves (assigned to nobody) with its run back at the creatives stage.
      const state = withRunsAt(buildCheckpoint('plan_approved'), 'org-shapla-weaves', 'creatives');
      await startWith(state, TANVIR);
      expect((await listStudioQueue()).map((item) => item.organisation.id)).toEqual([
        'org-gazipur-nursery',
        KANCHAN,
      ]);
      await startWith(state, NUSRAT);
      expect((await listStudioQueue()).map((item) => item.organisation.id).sort()).toEqual([
        'org-gazipur-nursery',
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

describe('updateCreative', () => {
  describe('happy paths', () => {
    it('staff updates copy and style while in staff_review and client sees it after approval', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const firstId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await updateCreative({
        runId: id,
        creativeId: firstId,
        headline: 'Fresh cakes daily',
        primaryText: 'Handcrafted in Dhanmondi for every celebration.',
        callToAction: 'order_now',
        textAlign: 'center',
        scrim: true,
      });

      const updated = (await getCreativeSet(id))?.creatives[0];
      expect(updated).toMatchObject({
        id: firstId,
        headline: 'Fresh cakes daily',
        primaryText: 'Handcrafted in Dhanmondi for every celebration.',
        callToAction: 'order_now',
        textAlign: 'center',
        scrim: true,
      });

      await approveCreatives({ runId: id, side: 'staff' });
      await signIn({ email: FARZANA });
      const clientView = (await getCreativeSet(id))?.creatives[0];
      expect(clientView?.headline).toBe('Fresh cakes daily');
      expect(clientView?.textAlign).toBe('center');
      expect(clientView?.scrim).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('accepts long Bangla/Unicode copy and trims surrounding whitespace', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const firstId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await updateCreative({
        runId: id,
        creativeId: firstId,
        headline: '  জন্মদিনের স্পেশাল কেক  ',
        primaryText: 'ধানমন্ডি ও বনানীতে দ্রুত ডেলিভারি। আপনার পছন্দের ফ্লেভার বেছে নিন।',
        callToAction: 'learn_more',
        textAlign: 'right',
        scrim: false,
      });

      const updated = (await getCreativeSet(id))?.creatives[0];
      expect(updated?.headline).toBe('জন্মদিনের স্পেশাল কেক');
      expect(updated?.textAlign).toBe('right');
      expect(updated?.scrim).toBe(false);
    });
  });

  describe('error cases', () => {
    it('rejects a client with forbidden', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const firstId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await signIn({ email: FARZANA });
      await expect(
        updateCreative({
          runId: id,
          creativeId: firstId,
          headline: 'Client edit',
          primaryText: 'Should fail',
          callToAction: 'order_now',
        }),
      ).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('rejects edits after staff_review (client_review or approved) with invalid_transition', async () => {
      await startAt('creatives_in_client_review', TANVIR);
      const id = await runId();
      const firstId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await expect(
        updateCreative({
          runId: id,
          creativeId: firstId,
          headline: 'Too late',
          primaryText: 'Already sent',
          callToAction: 'order_now',
        }),
      ).rejects.toMatchObject({ code: 'invalid_transition' });
    });

    it('rejects blank headline or primaryText with invalid_input', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const firstId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await expect(
        updateCreative({
          runId: id,
          creativeId: firstId,
          headline: '   ',
          primaryText: 'Valid text',
          callToAction: 'order_now',
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });
    });

    it('rejects an unknown creativeId with not_found', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });

      await expect(
        updateCreative({
          runId: id,
          creativeId: 'creative-does-not-exist',
          headline: 'Valid',
          primaryText: 'Valid',
          callToAction: 'order_now',
        }),
      ).rejects.toMatchObject({ code: 'not_found' });
    });
  });
});

describe('regenerateCreative', () => {
  describe('happy paths', () => {
    it('staff regenerates one creative in staff_review without changing the others', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const before = await getCreativeSet(id);
      const firstBefore = before?.creatives[0];
      const secondBefore = before?.creatives[1];
      expect(firstBefore).toBeDefined();

      await regenerateCreative({
        runId: id,
        creativeId: firstBefore?.id ?? '',
        feedback: 'Highlight Eid cookie boxes instead',
      });

      const after = await getCreativeSet(id);
      expect(after?.creatives[0]?.id).toBe(firstBefore?.id);
      expect(after?.creatives[0]?.headline).not.toBe(firstBefore?.headline);
      expect(after?.creatives[1]).toEqual(secondBefore);

      await approveCreatives({ runId: id, side: 'staff' });
      await signIn({ email: FARZANA });
      expect((await getCreativeSet(id))?.creatives[0]?.headline).toBe(
        after?.creatives[0]?.headline,
      );
    });
  });

  describe('edge cases', () => {
    it('cycles deterministically through variants and accepts Bangla feedback', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const creativeId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';
      const headlines: string[] = [];

      for (let i = 0; i < 3; i += 1) {
        await regenerateCreative({
          runId: id,
          creativeId,
          feedback: 'বাংলা ফিডব্যাক: আরও সুন্দর শিরোনাম দিন',
        });
        headlines.push((await getCreativeSet(id))?.creatives[0]?.headline ?? '');
      }

      expect(new Set(headlines).size).toBe(3);
    });
  });

  describe('error cases', () => {
    it('rejects a client with forbidden', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });
      const creativeId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await signIn({ email: FARZANA });
      await expect(regenerateCreative({ runId: id, creativeId })).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('rejects regeneration after staff_review with invalid_transition', async () => {
      await startAt('creatives_in_client_review', TANVIR);
      const id = await runId();
      const creativeId = (await getCreativeSet(id))?.creatives[0]?.id ?? '';

      await expect(regenerateCreative({ runId: id, creativeId })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('rejects an unknown creativeId with not_found', async () => {
      await startAt('plan_approved', TANVIR);
      const id = await runId();
      await generateCreatives({ runId: id });

      await expect(
        regenerateCreative({ runId: id, creativeId: 'creative-missing' }),
      ).rejects.toMatchObject({ code: 'not_found' });
    });
  });
});
