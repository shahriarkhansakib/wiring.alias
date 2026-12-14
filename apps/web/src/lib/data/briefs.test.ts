import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  approveBrief,
  getAnsweredChangeRequest,
  getBrief,
  getBriefById,
  getBriefVersions,
  requestBriefChanges,
} from './briefs';
import { buildCheckpoint } from './checkpoints';
import { listKnowledgeFacts } from './knowledge';
import { getCurrentRun } from './runs';
import { signIn } from './session';
import { FARZANA, KAMRUL, NADIA, NUSRAT, RASHED, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';

async function runId(): Promise<string> {
  const run = await getCurrentRun(KANCHAN);
  if (!run) throw new Error('expected a run');
  return run.id;
}

describe('briefs', () => {
  describe('happy paths', () => {
    it('staff approve brief v1: staff_review → client_review, with one record', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      await approveBrief({ runId: await runId(), side: 'staff' });
      const brief = await getBrief(await runId());
      expect(brief?.status).toBe('client_review');
      expect(brief?.approvals).toEqual([
        expect.objectContaining({ by: 'persona-tanvir', side: 'staff', decision: 'approved' }),
      ]);
    });

    it('the client approves: approved, the run moves to the plan, a fact is learned', async () => {
      await startAt('brief_in_client_review', FARZANA);
      await approveBrief({ runId: await runId(), side: 'client' });
      expect((await getBrief(await runId()))?.status).toBe('approved');
      expect((await getCurrentRun(KANCHAN))?.stage).toBe('plan');
      expect((await listKnowledgeFacts(KANCHAN)).map((f) => f.source)).toEqual(['chat', 'brief']);
    });

    it('the client requests changes (D6): v1 closed with the comment, v2 in staff_review', async () => {
      await startAt('brief_in_client_review', FARZANA);
      await requestBriefChanges({
        runId: await runId(),
        comment: 'Add cookie boxes for Eid gifts',
      });
      await signIn({ email: TANVIR });
      const versions = await getBriefVersions(await runId());
      expect(versions.map((b) => [b.version, b.status])).toEqual([
        [1, 'changes_requested'],
        [2, 'staff_review'],
      ]);
      expect(versions[0]?.approvals.at(-1)?.comment).toBe('Add cookie boxes for Eid gifts');
      expect(versions[1]?.offer).toContain('cookie boxes');
    });
  });

  describe('edge cases', () => {
    it('while v2 is in staff review the client sees v1 only, read-only (Q1)', async () => {
      await startAt('brief_in_client_review', FARZANA);
      await requestBriefChanges({ runId: await runId(), comment: 'More pink, please' });
      const versions = await getBriefVersions(await runId());
      expect(versions.map((b) => b.version)).toEqual([1]);
      expect((await getBrief(await runId()))?.status).toBe('changes_requested');
    });

    it('the second version goes through staff and then the client, like the first', async () => {
      await startAt('brief_in_client_review', FARZANA);
      await requestBriefChanges({ runId: await runId(), comment: 'Add cookie boxes' });
      await signIn({ email: TANVIR });
      await approveBrief({ runId: await runId(), side: 'staff' });
      await signIn({ email: FARZANA });
      await approveBrief({ runId: await runId(), side: 'client' });
      expect((await getBriefVersions(await runId())).map((b) => b.status)).toEqual([
        'changes_requested',
        'approved',
      ]);
    });

    it('a third version is possible: each change request adds one', async () => {
      await startAt('brief_in_client_review', FARZANA);
      for (let round = 0; round < 2; round += 1) {
        await requestBriefChanges({ runId: await runId(), comment: `Round ${round + 1}` });
        await signIn({ email: TANVIR });
        await approveBrief({ runId: await runId(), side: 'staff' });
        await signIn({ email: FARZANA });
      }
      expect((await getBriefVersions(await runId())).map((b) => b.version)).toEqual([1, 2, 3]);
    });

    it('a client never gets a brief in staff_review, by run or by id (Q1)', async () => {
      await startAt('brief_in_staff_review', FARZANA);
      expect(await getBrief(await runId())).toBeNull();
      expect(await getBriefVersions(await runId())).toEqual([]);
      await signIn({ email: TANVIR });
      const id = (await getBrief(await runId()))?.id ?? '';
      await signIn({ email: FARZANA });
      expect(await getBriefById(id)).toBeNull();
    });

    it('an admin can approve on the staff side too', async () => {
      await startAt('brief_in_staff_review', NUSRAT);
      await approveBrief({ runId: await runId(), side: 'staff' });
      expect((await getBrief(await runId()))?.approvals[0]?.by).toBe('persona-nusrat');
    });
  });

  describe('error cases', () => {
    it('approving an already approved brief is invalid_transition', async () => {
      await startAt('brief_approved', FARZANA);
      await expect(approveBrief({ runId: await runId(), side: 'client' })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('the client approving before staff is invalid_transition', async () => {
      await startAt('brief_in_staff_review', FARZANA);
      await expect(approveBrief({ runId: await runId(), side: 'client' })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('staff approving on the client’s side is forbidden', async () => {
      await startAt('brief_in_client_review', TANVIR);
      await expect(approveBrief({ runId: await runId(), side: 'client' })).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('a client approving on the staff side is forbidden', async () => {
      await startAt('brief_in_staff_review', FARZANA);
      await expect(approveBrief({ runId: await runId(), side: 'staff' })).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it.each(['', '   ', '\n'])('a blank change request %j is empty_comment', async (comment) => {
      await startAt('brief_in_client_review', FARZANA);
      await expect(requestBriefChanges({ runId: await runId(), comment })).rejects.toMatchObject({
        code: 'empty_comment',
      });
    });

    it('a client acting on another organisation’s brief is forbidden', async () => {
      await startAt('brief_in_client_review', FARZANA);
      const id = await runId();
      await signIn({ email: RASHED });
      await expect(approveBrief({ runId: id, side: 'client' })).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('an unknown run is not_found; signed out is not_signed_in', async () => {
      await startAt('brief_in_client_review', FARZANA);
      const id = await runId();
      await expect(approveBrief({ runId: 'run-404', side: 'client' })).rejects.toMatchObject({
        code: 'not_found',
      });
      await startAt('brief_in_client_review');
      await expect(approveBrief({ runId: id, side: 'client' })).rejects.toMatchObject({
        code: 'not_signed_in',
      });
    });
  });
});

describe('getAnsweredChangeRequest (the comment a version answers, D6)', () => {
  async function versionIds(): Promise<string[]> {
    return (await getBriefVersions(await runId())).map((brief) => brief.id);
  }

  describe('happy paths', () => {
    it("brief v2 answers the client's change request, with its comment", async () => {
      await startAt('brief_in_client_review', FARZANA);
      await requestBriefChanges({
        runId: await runId(),
        comment: 'Add cookie boxes for Eid gifts',
      });
      await signIn({ email: TANVIR });
      const [, v2] = await versionIds();
      expect(await getAnsweredChangeRequest(v2 ?? '')).toMatchObject({
        by: 'persona-farzana',
        side: 'client',
        decision: 'changes_requested',
        comment: 'Add cookie boxes for Eid gifts',
      });
    });

    it('Karnafuli Leatherworks brief v2 answers Nadia’s change request for Nusrat while hiding v2 from Nadia (Q1)', async () => {
      await startAt('start', NUSRAT);
      const versions = await getBriefVersions('run-karnafuli-1');
      expect(versions.map((b) => `${b.id}:${b.status}`)).toEqual([
        'brief-karnafuli-1-v1:changes_requested',
        'brief-karnafuli-1-v2:staff_review',
      ]);
      expect(await getAnsweredChangeRequest('brief-karnafuli-1-v2')).toMatchObject({
        by: 'persona-nadia',
        side: 'client',
        decision: 'changes_requested',
        comment: 'Please highlight our lifetime stitch warranty and add Chattogram pickup.',
      });

      await signIn({ email: NADIA });
      expect((await getBriefVersions('run-karnafuli-1')).map((b) => b.id)).toEqual([
        'brief-karnafuli-1-v1',
      ]);
      expect((await getBrief('run-karnafuli-1'))?.id).toBe('brief-karnafuli-1-v1');
      expect(await getBriefById('brief-karnafuli-1-v2')).toBeNull();

      await signIn({ email: KAMRUL });
      expect(await getBriefVersions('run-sreemangal-1')).toEqual([]);
      expect(await getBrief('run-sreemangal-1')).toBeNull();
      expect(await getBriefById('brief-sreemangal-1-v1')).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('brief v1 answers no change request', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const [v1] = await versionIds();
      expect(await getAnsweredChangeRequest(v1 ?? '')).toBeNull();
    });

    it('an unknown brief id reads as null', async () => {
      await startAt('brief_approved', NUSRAT);
      expect(await getAnsweredChangeRequest('brief-unknown')).toBeNull();
    });
  });

  describe('error cases', () => {
    it("another client's brief is forbidden", async () => {
      await startAt('brief_approved', RASHED);
      const briefs = buildCheckpoint('brief_approved').briefs;
      const kanchanBrief = briefs.find((brief) => brief.businessName === 'Kanchan Bake House');
      await expect(getAnsweredChangeRequest(kanchanBrief?.id ?? '')).rejects.toMatchObject({
        code: 'forbidden',
      });
      await signIn({ email: TANVIR });
      await expect(getAnsweredChangeRequest('brief-karnafuli-1-v2')).rejects.toMatchObject({
        code: 'forbidden',
      });
    });
  });
});
