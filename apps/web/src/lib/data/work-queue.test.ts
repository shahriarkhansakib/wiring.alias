import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrief, getBriefVersions, requestBriefChanges } from './briefs';
import { buildCheckpoint } from './checkpoints';
import { getCurrentRun } from './runs';
import { signIn } from './session';
import { FARZANA, NUSRAT, startAt, TANVIR } from './test-support';
import { getStaffWork, staffWorkOf } from './work-queue';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';
const NONE = {
  chatsWaiting: 0,
  briefsToReview: 0,
  firstBriefToReviewId: null,
  plansToWork: 0,
  creativesToWork: 0,
  readyToPublish: 0,
};

describe('getStaffWork (the admin dashboard counts)', () => {
  describe('happy paths', () => {
    it('brief v1 in staff_review: one brief to review, linked by its id', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const run = await getCurrentRun(KANCHAN);
      const brief = await getBrief(run?.id ?? '');
      expect(await getStaffWork()).toEqual({
        ...NONE,
        chatsWaiting: 1,
        briefsToReview: 1,
        firstBriefToReviewId: brief?.id,
      });
    });

    it('counts a plan to generate, then creatives to generate, then a campaign to publish', async () => {
      await startAt('brief_approved', TANVIR);
      expect(await getStaffWork()).toMatchObject({ plansToWork: 1, creativesToWork: 0 });
      await startAt('plan_approved', TANVIR);
      expect(await getStaffWork()).toMatchObject({ plansToWork: 0, creativesToWork: 1 });
      await startAt('meta_connected', TANVIR);
      expect(await getStaffWork()).toMatchObject({ creativesToWork: 0, readyToPublish: 1 });
    });

    it('scope "mine" filters an admin’s counts to only clients assigned to them', () => {
      const state = buildCheckpoint('brief_in_staff_review');
      const nusrat = state.personas.find((candidate) => candidate.id === 'persona-nusrat');
      if (!nusrat) throw new Error('no persona-nusrat');
      const withNusratAssigned = {
        ...state,
        organisations: state.organisations.map((org) =>
          org.id === KANCHAN
            ? { ...org, assignedStaffIds: [...org.assignedStaffIds, 'persona-nusrat'] }
            : org,
        ),
      };
      // All clients: Kanchan Catering (chat waiting) + Kanchan Bake House (brief in staff_review)
      expect(staffWorkOf(withNusratAssigned, nusrat, { scope: 'all' })).toMatchObject({
        chatsWaiting: 1,
        briefsToReview: 1,
      });
      // My clients: only Kanchan Bake House is assigned to Nusrat
      expect(staffWorkOf(withNusratAssigned, nusrat, { scope: 'mine' })).toMatchObject({
        chatsWaiting: 0,
        briefsToReview: 1,
      });
    });
  });

  describe('edge cases', () => {
    it('after a change request, brief v2 counts once and the link opens v2, not v1', async () => {
      await startAt('brief_in_client_review', FARZANA);
      const run = await getCurrentRun(KANCHAN);
      await requestBriefChanges({
        runId: run?.id ?? '',
        comment: 'Add cookie boxes for Eid gifts',
      });
      await signIn({ email: TANVIR });
      const [, v2] = await getBriefVersions(run?.id ?? '');
      expect(await getStaffWork()).toMatchObject({
        briefsToReview: 1,
        firstBriefToReviewId: v2?.id,
      });
    });

    it("at start only Kanchan Catering's chat waits for staff", async () => {
      await startAt('start', TANVIR);
      expect(await getStaffWork()).toEqual({ ...NONE, chatsWaiting: 1 });
    });

    it('waits for the client, not staff, while an output is in client_review', async () => {
      await startAt('plan_in_client_review', TANVIR);
      expect(await getStaffWork()).toMatchObject({ briefsToReview: 0, plansToWork: 0 });
    });

    it('creatives approved without Meta connected are not ready to publish (D9)', async () => {
      await startAt('creatives_approved', NUSRAT);
      expect(await getStaffWork()).toMatchObject({ readyToPublish: 0 });
    });

    it("only the admin counts Shapla Weaves' work (D2: Tanvir is not assigned to it)", () => {
      const state = buildCheckpoint('start');
      // Shapla Weaves has no conversation in the fixtures, so give it one waiting for staff.
      const withShaplaWaiting = {
        ...state,
        conversations: [
          ...state.conversations,
          {
            id: 'conversation-shapla-test',
            organisationId: 'org-shapla-weaves',
            runId: null,
            state: 'waiting_for_staff' as const,
            assignedStaffId: null,
          },
        ],
      };
      const persona = (id: string) => {
        const found = state.personas.find((candidate) => candidate.id === id);
        if (!found) throw new Error(`no persona ${id}`);
        return found;
      };
      expect(staffWorkOf(withShaplaWaiting, persona('persona-tanvir')).chatsWaiting).toBe(1);
      expect(staffWorkOf(withShaplaWaiting, persona('persona-nusrat')).chatsWaiting).toBe(2);
    });

    it('admin with no assigned clients gets zero counts under scope "mine"', async () => {
      await startAt('brief_in_staff_review', NUSRAT);
      expect(await getStaffWork({ scope: 'all' })).toMatchObject({
        chatsWaiting: 1,
        briefsToReview: 1,
      });
      expect(await getStaffWork({ scope: 'mine' })).toEqual(NONE);
    });
  });

  describe('error cases', () => {
    it('a client is forbidden', async () => {
      await startAt('brief_in_staff_review', FARZANA);
      await expect(getStaffWork()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('nobody signed in is not_signed_in', async () => {
      await startAt('start', null);
      await expect(getStaffWork()).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('rejects an unknown scope value with invalid_input', async () => {
      await startAt('start', NUSRAT);
      await expect(getStaffWork({ scope: 'invalid' as unknown as 'all' })).rejects.toMatchObject({
        code: 'invalid_input',
      });
    });
  });
});
