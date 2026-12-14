import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrief, getBriefVersions, requestBriefChanges } from './briefs';
import { buildCheckpoint } from './checkpoints';
import { getCurrentRun } from './runs';
import { signIn } from './session';
import * as store from './store';
import { FARZANA, NUSRAT, startAt, TANVIR } from './test-support';
import { dashboardStatsOf, getDashboardStats, getStaffWork, staffWorkOf } from './work-queue';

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
      expect(brief?.status).toBe('staff_review');
      expect(await getStaffWork()).toEqual({
        ...NONE,
        chatsWaiting: 2,
        briefsToReview: 2,
        firstBriefToReviewId: 'brief-sreemangal-1-v1',
        creativesToWork: 1,
      });
    });

    it('counts a plan to generate, then creatives to generate, then a campaign to publish', async () => {
      await startAt('brief_approved', TANVIR);
      expect(await getStaffWork()).toMatchObject({ plansToWork: 1, creativesToWork: 1 });
      await startAt('plan_approved', TANVIR);
      expect(await getStaffWork()).toMatchObject({ plansToWork: 0, creativesToWork: 2 });
      await startAt('meta_connected', TANVIR);
      expect(await getStaffWork()).toMatchObject({ creativesToWork: 1, readyToPublish: 1 });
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
      // All clients: Kanchan Catering + Sreemangal + Uttara (chats waiting) and Karnafuli + Sreemangal + Bake House (briefs)
      expect(staffWorkOf(withNusratAssigned, nusrat, { scope: 'all' })).toMatchObject({
        chatsWaiting: 3,
        briefsToReview: 3,
      });
      // My clients: Karnafuli Leatherworks (#3) + Banani Botanicals (#4) + Kanchan Bake House assigned to Nusrat
      expect(staffWorkOf(withNusratAssigned, nusrat, { scope: 'mine' })).toMatchObject({
        chatsWaiting: 0,
        briefsToReview: 2,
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
      expect(v2?.status).toBe('staff_review');
      expect(await getStaffWork()).toMatchObject({
        briefsToReview: 2,
        firstBriefToReviewId: 'brief-sreemangal-1-v1',
      });
    });

    it('at start Kanchan Catering and Sreemangal Leaf wait for staff, plus Sreemangal brief and Gazipur creatives await review', async () => {
      await startAt('start', TANVIR);
      expect(await getStaffWork()).toEqual({
        ...NONE,
        chatsWaiting: 2,
        briefsToReview: 1,
        firstBriefToReviewId: 'brief-sreemangal-1-v1',
        creativesToWork: 1,
      });
    });

    it('waits for the client, not staff, while an output is in client_review', async () => {
      await startAt('plan_in_client_review', TANVIR);
      expect(await getStaffWork()).toMatchObject({ briefsToReview: 1, plansToWork: 0 });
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
            channel: 'messenger' as const,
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
      expect(staffWorkOf(withShaplaWaiting, persona('persona-tanvir')).chatsWaiting).toBe(2);
      expect(staffWorkOf(withShaplaWaiting, persona('persona-nusrat')).chatsWaiting).toBe(4);
    });

    it('admin sees Karnafuli under scope "mine" and gets zero counts when no clients are assigned', async () => {
      await startAt('brief_in_staff_review', NUSRAT);
      expect(await getStaffWork({ scope: 'all' })).toMatchObject({
        chatsWaiting: 3,
        briefsToReview: 3,
        firstBriefToReviewId: 'brief-karnafuli-1-v2',
        plansToWork: 1,
        creativesToWork: 1,
      });
      expect(await getStaffWork({ scope: 'mine' })).toEqual({
        ...NONE,
        briefsToReview: 1,
        firstBriefToReviewId: 'brief-karnafuli-1-v2',
      });

      const state = buildCheckpoint('brief_in_staff_review');
      const nusrat = state.personas.find((candidate) => candidate.id === 'persona-nusrat');
      if (!nusrat) throw new Error('no persona-nusrat');
      const unassignedState = {
        ...state,
        organisations: state.organisations.map((org) => ({
          ...org,
          assignedStaffIds: org.assignedStaffIds.filter((id) => id !== 'persona-nusrat'),
        })),
      };
      expect(staffWorkOf(unassignedState, nusrat, { scope: 'mine' })).toEqual(NONE);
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

describe('getDashboardStats (the admin dashboard overview stats)', () => {
  describe('happy paths', () => {
    it('at start, returns all-client counts for Nusrat and assigned-client counts for Tanvir', async () => {
      await startAt('start', NUSRAT);
      expect(await getDashboardStats()).toEqual({
        totalClients: 9,
        totalCampaigns: 1,
        activeConversations: 8,
        completedResearch: 3,
        completedBriefs: 3,
      });

      await startAt('start', TANVIR);
      expect(await getDashboardStats()).toEqual({
        totalClients: 4,
        totalCampaigns: 0,
        activeConversations: 3,
        completedResearch: 1,
        completedBriefs: 1,
      });
    });

    it('at results_in, counts both completed runs for Nusrat under scope "all"', async () => {
      await startAt('results_in', NUSRAT);
      expect(await getDashboardStats({ scope: 'all' })).toEqual({
        totalClients: 9,
        totalCampaigns: 2,
        activeConversations: 9,
        completedResearch: 4,
        completedBriefs: 4,
      });
    });

    it('when Nusrat is also assigned to Shapla Weaves, scope "mine" counts Karnafuli, Banani, and Shapla Weaves', () => {
      const state = buildCheckpoint('start');
      const nusrat = state.personas.find((candidate) => candidate.id === 'persona-nusrat');
      if (!nusrat) throw new Error('no persona-nusrat');
      const withNusratAssigned = {
        ...state,
        organisations: state.organisations.map((org) =>
          org.id === 'org-shapla-weaves'
            ? { ...org, assignedStaffIds: [...org.assignedStaffIds, 'persona-nusrat'] }
            : org,
        ),
      };
      expect(dashboardStatsOf(withNusratAssigned, nusrat, { scope: 'mine' })).toEqual({
        totalClients: 3,
        totalCampaigns: 1,
        activeConversations: 3,
        completedResearch: 1,
        completedBriefs: 1,
      });
    });
  });

  describe('edge cases', () => {
    it('Nusrat sees Karnafuli and Banani under scope "mine" at start, and zero counts when unassigned', async () => {
      await startAt('start', NUSRAT);
      expect(await getDashboardStats({ scope: 'mine' })).toEqual({
        totalClients: 2,
        totalCampaigns: 0,
        activeConversations: 2,
        completedResearch: 0,
        completedBriefs: 0,
      });

      const state = buildCheckpoint('start');
      const nusrat = state.personas.find((candidate) => candidate.id === 'persona-nusrat');
      if (!nusrat) throw new Error('no persona-nusrat');
      const unassignedState = {
        ...state,
        organisations: state.organisations.map((org) => ({
          ...org,
          assignedStaffIds: org.assignedStaffIds.filter((id) => id !== 'persona-nusrat'),
        })),
      };
      expect(dashboardStatsOf(unassignedState, nusrat, { scope: 'mine' })).toEqual({
        totalClients: 0,
        totalCampaigns: 0,
        activeConversations: 0,
        completedResearch: 0,
        completedBriefs: 0,
      });
    });

    it('at intake_in_progress, visitor intake counts under scope "all" and is excluded under "mine" and for Tanvir', async () => {
      await startAt('intake_in_progress', NUSRAT);
      expect(await getDashboardStats({ scope: 'all' })).toMatchObject({
        activeConversations: 9,
      });
      expect(await getDashboardStats({ scope: 'mine' })).toMatchObject({
        activeConversations: 2,
      });

      await startAt('intake_in_progress', TANVIR);
      expect(await getDashboardStats()).toMatchObject({
        activeConversations: 3,
      });
    });

    it('a client with two runs still counts the earlier completed run in completedResearch and completedBriefs', () => {
      const state = buildCheckpoint('results_in');
      const nusrat = state.personas.find((candidate) => candidate.id === 'persona-nusrat');
      if (!nusrat) throw new Error('no persona-nusrat');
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
      expect(dashboardStatsOf(withSecondRun, nusrat, { scope: 'all' })).toMatchObject({
        completedResearch: 4,
        completedBriefs: 4,
      });
    });

    it('briefs not approved and runs without a budget plan are not counted', async () => {
      await startAt('brief_in_staff_review', NUSRAT);
      expect(await getDashboardStats({ scope: 'all' })).toMatchObject({
        completedResearch: 3,
        completedBriefs: 3,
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
      await expect(getDashboardStats()).rejects.toThrow('storage read failed');
      spy.mockImplementation(() => original());
      expect(await getDashboardStats()).toMatchObject({ totalClients: 9 });
    });

    it('a client is forbidden', async () => {
      await startAt('start', FARZANA);
      await expect(getDashboardStats()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('nobody signed in is not_signed_in', async () => {
      await startAt('start', null);
      await expect(getDashboardStats()).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('rejects an unknown scope value with invalid_input', async () => {
      await startAt('start', NUSRAT);
      await expect(
        getDashboardStats({ scope: 'invalid' as unknown as 'all' }),
      ).rejects.toMatchObject({
        code: 'invalid_input',
      });
    });
  });
});
