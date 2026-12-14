import { afterEach, describe, expect, it, vi } from 'vitest';
import { approvePlan, generatePlan, getPlan, getPlanVersions, listPlannerQueue } from './plans';
import { getCurrentRun } from './runs';
import { signIn } from './session';
import { FARZANA, NUSRAT, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';
const runId = async () => (await getCurrentRun(KANCHAN))?.id ?? '';

describe('budget plans', () => {
  describe('happy paths', () => {
    it('staff generate plan v1 for an approved brief, straight to staff_review (D8)', async () => {
      await startAt('brief_approved', TANVIR);
      await generatePlan({ runId: await runId() });
      const plan = await getPlan(await runId());
      expect(plan).toMatchObject({ version: 1, status: 'staff_review', total: 3_000_000 });
    });

    it('staff then the client approve; the run moves on to the creatives', async () => {
      await startAt('plan_in_client_review', FARZANA);
      await approvePlan({ runId: await runId(), side: 'client' });
      expect((await getPlan(await runId()))?.status).toBe('approved');
      expect((await getCurrentRun(KANCHAN))?.stage).toBe('creatives');
    });
  });

  describe('edge cases', () => {
    it('a client sees no plan while it is in staff review (Q1)', async () => {
      await startAt('brief_approved', TANVIR);
      await generatePlan({ runId: await runId() });
      await signIn({ email: FARZANA });
      expect(await getPlan(await runId())).toBeNull();
      expect(await getPlanVersions(await runId())).toEqual([]);
    });

    it('a run without a plan yet reads as null', async () => {
      await startAt('brief_approved', NUSRAT);
      expect(await getPlan(await runId())).toBeNull();
    });
  });

  describe('error cases', () => {
    it('generating before the brief is approved is invalid_transition', async () => {
      await startAt('brief_in_client_review', TANVIR);
      await expect(generatePlan({ runId: await runId() })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('generating a second plan is invalid_transition', async () => {
      await startAt('plan_in_client_review', TANVIR);
      await expect(generatePlan({ runId: await runId() })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('a client can’t generate a plan (forbidden)', async () => {
      await startAt('brief_approved', FARZANA);
      await expect(generatePlan({ runId: await runId() })).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('approving an already approved plan is invalid_transition', async () => {
      await startAt('plan_approved', FARZANA);
      await expect(approvePlan({ runId: await runId(), side: 'client' })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('approving a plan that doesn’t exist is not_found', async () => {
      await startAt('brief_approved', TANVIR);
      await expect(approvePlan({ runId: await runId(), side: 'staff' })).rejects.toMatchObject({
        code: 'not_found',
      });
    });
  });
});

describe('listPlannerQueue (the AG-4 planner)', () => {
  describe('happy paths', () => {
    it('an approved brief waits for a plan, then shows the plan staff generated', async () => {
      await startAt('brief_approved', TANVIR);
      const [waiting] = await listPlannerQueue();
      expect(waiting).toMatchObject({
        organisation: { id: KANCHAN },
        brief: { status: 'approved' },
        plan: null,
      });
      await generatePlan({ runId: await runId() });
      const [generated] = await listPlannerQueue();
      expect(generated?.plan).toMatchObject({ version: 1, status: 'staff_review' });
    });
  });

  describe('edge cases', () => {
    it('is empty before any brief is approved, and again once the client approves the plan', async () => {
      await startAt('brief_in_client_review', TANVIR);
      expect(await listPlannerQueue()).toEqual([]);
      await startAt('plan_approved', TANVIR);
      expect(await listPlannerQueue()).toEqual([]);
    });

    it('keeps a plan in client_review in the queue (waiting for the client)', async () => {
      await startAt('plan_in_client_review', NUSRAT);
      const queue = await listPlannerQueue();
      expect(queue.map((item) => item.organisation.id)).toEqual([
        'org-uttara-fitwear',
        'org-kanchan-bake-house',
      ]);
      expect(queue[0]?.plan?.status).toBe('staff_review');
      expect(queue[1]?.plan?.status).toBe('client_review');
    });

    it('admin sees Uttara Fitwear (oldest startedAt) in Planner at start while operators do not', async () => {
      await startAt('start', TANVIR);
      expect(await listPlannerQueue()).toEqual([]);
      await signIn({ email: NUSRAT });
      const queue = await listPlannerQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0]).toMatchObject({
        organisation: { id: 'org-uttara-fitwear' },
        brief: { status: 'approved' },
        plan: { status: 'staff_review' },
      });
    });
  });

  describe('error cases', () => {
    it('a client is forbidden', async () => {
      await startAt('brief_approved', FARZANA);
      await expect(listPlannerQueue()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('nobody signed in is not_signed_in', async () => {
      await startAt('brief_approved', null);
      await expect(listPlannerQueue()).rejects.toMatchObject({ code: 'not_signed_in' });
    });
  });
});
