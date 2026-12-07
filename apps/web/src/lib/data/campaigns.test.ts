import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countCampaignsAwaitingResults,
  getCampaign,
  getCampaignForRun,
  getCampaignMetrics,
  getInsight,
  getInsightSummary,
  listCampaigns,
  listPublishingQueue,
  publishCampaign,
  recordResults,
  skipToResults,
} from './campaigns';
import { buildCheckpoint } from './checkpoints';
import { connectMeta } from './meta';
import { getCurrentRun } from './runs';
import { signIn, signOut } from './session';
import { readState } from './store';
import { FARZANA, NUSRAT, startAt, startWith, TANVIR, withRunsAt } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';
const runId = async () => (await getCurrentRun(KANCHAN))?.id ?? '';

describe('campaigns, results and insights', () => {
  describe('happy paths', () => {
    it('staff publish: a live campaign on the plan’s budget; the run is live', async () => {
      await startAt('meta_connected', TANVIR);
      const campaign = await publishCampaign({ runId: await runId() });
      expect(campaign).toMatchObject({
        status: 'live',
        budget: 3_000_000,
        organisationId: KANCHAN,
      });
      expect((await getCurrentRun(KANCHAN))?.stage).toBe('live');
      expect(await getCampaign(campaign.id)).toEqual(campaign);
    });

    it('results come in after 14 days: the story’s metrics, an insight, the stage results', async () => {
      await startAt('meta_connected', TANVIR);
      const campaign = await publishCampaign({ runId: await runId() });
      await recordResults({ campaignId: campaign.id });
      const metrics = await getCampaignMetrics(campaign.id);
      expect(metrics).toMatchObject({
        spend: 2_845_000,
        impressions: 182_400,
        clicks: 3_720,
        messages: 214,
      });
      expect(Date.parse(metrics?.to ?? '') - Date.parse(metrics?.from ?? '')).toBe(
        14 * 24 * 3_600_000,
      );
      expect((await getCurrentRun(KANCHAN))?.stage).toBe('results');
      expect((await getInsight(campaign.id))?.recommendations.length).toBeGreaterThan(0);
    });

    it('the client sees the insight summary only (D14)', async () => {
      await startAt('results_in', FARZANA);
      const [campaign] = await listCampaigns(KANCHAN);
      const summary = await getInsightSummary(campaign?.id ?? '');
      expect(summary?.summary).toContain('214 message conversations');
      expect(summary).not.toHaveProperty('recommendations');
      expect(summary).not.toHaveProperty('findings');
    });
  });

  describe('edge cases', () => {
    it('recording results moves the demo clock to the end of the campaign', async () => {
      await startAt('meta_connected', TANVIR);
      const campaign = await publishCampaign({ runId: await runId() });
      await recordResults({ campaignId: campaign.id });
      expect(Date.parse(readState().clock)).toBeGreaterThan(
        Date.parse(campaign.publishedAt) + 14 * 24 * 3_600_000,
      );
    });

    it('recording results needs no signed-in persona (Meta and the insights agent)', async () => {
      await startAt('meta_connected', TANVIR);
      const campaign = await publishCampaign({ runId: await runId() });
      await signOut();
      await recordResults({ campaignId: campaign.id });
      expect(readState().campaignMetrics.some((m) => m.campaignId === campaign.id)).toBe(true);
    });

    it('recording results for an unknown campaign is not_found', async () => {
      await startAt('results_in');
      await expect(recordResults({ campaignId: 'campaign-404' })).rejects.toMatchObject({
        code: 'not_found',
      });
    });

    it('before publishing, the run has no campaign and no metrics', async () => {
      await startAt('meta_connected', FARZANA);
      expect(await getCampaignForRun(await runId())).toBeNull();
      expect(await listCampaigns(KANCHAN)).toEqual([]);
    });

    it('a campaign with no results yet has null metrics', async () => {
      await startAt('meta_connected', TANVIR);
      const campaign = await publishCampaign({ runId: await runId() });
      expect(await getCampaignMetrics(campaign.id)).toBeNull();
      expect(await getInsight(campaign.id)).toBeNull();
    });
  });

  describe('error cases', () => {
    it('publishing without Meta connected is meta_not_connected', async () => {
      await startAt('creatives_approved', TANVIR);
      await expect(publishCampaign({ runId: await runId() })).rejects.toMatchObject({
        code: 'meta_not_connected',
      });
    });

    it('publishing before the creatives are approved is invalid_transition', async () => {
      await startAt('creatives_in_client_review', TANVIR);
      await expect(publishCampaign({ runId: await runId() })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('publishing twice is invalid_transition', async () => {
      await startAt('results_in', TANVIR);
      await expect(publishCampaign({ runId: await runId() })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('recording results twice is invalid_transition', async () => {
      await startAt('results_in', NUSRAT);
      const [campaign] = await listCampaigns(KANCHAN);
      await expect(recordResults({ campaignId: campaign?.id ?? '' })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('a client can’t publish (forbidden) or read the full insight (forbidden)', async () => {
      await startAt('meta_connected', FARZANA);
      await expect(publishCampaign({ runId: await runId() })).rejects.toMatchObject({
        code: 'forbidden',
      });
      await startAt('results_in', FARZANA);
      const [campaign] = await listCampaigns(KANCHAN);
      await expect(getInsight(campaign?.id ?? '')).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('an operator can’t read Shapla Weaves’ campaign (forbidden)', async () => {
      await startAt('start', TANVIR);
      await expect(getCampaign('campaign-shapla-1')).rejects.toMatchObject({ code: 'forbidden' });
      await signIn({ email: NUSRAT });
      expect((await getCampaign('campaign-shapla-1'))?.organisationId).toBe('org-shapla-weaves');
    });
  });
});

describe('listPublishingQueue (the publishing queue)', () => {
  describe('happy paths', () => {
    it('approved creatives wait for Meta, then are ready, then link to their campaign', async () => {
      await startAt('creatives_approved', FARZANA);
      await signIn({ email: TANVIR });
      const [blocked] = await listPublishingQueue();
      expect(blocked).toMatchObject({
        organisation: { id: KANCHAN },
        creativeSet: { status: 'approved' },
        metaConnection: { status: 'not_connected' },
        campaign: null,
      });

      await startAt('meta_connected', TANVIR);
      const [ready] = await listPublishingQueue();
      expect(ready?.metaConnection.status).toBe('connected');

      const campaign = await publishCampaign({ runId: await runId() });
      const [published] = await listPublishingQueue();
      expect(published?.campaign).toEqual(campaign);
    });
  });

  describe('edge cases', () => {
    it('is empty before the client approves the creatives, and once the results are in', async () => {
      await startAt('creatives_in_client_review', TANVIR);
      expect(await listPublishingQueue()).toEqual([]);
      await startAt('results_in', NUSRAT);
      expect(await listPublishingQueue()).toEqual([]);
    });

    it('a client connecting Meta moves the run from blocked to ready', async () => {
      await startAt('creatives_approved', FARZANA);
      await connectMeta({ organisationId: KANCHAN, adAccountId: 'act_1000000001' });
      await signIn({ email: NUSRAT });
      expect((await listPublishingQueue())[0]?.metaConnection.status).toBe('connected');
    });

    it('an operator sees only assigned clients; the admin sees every client (D2)', async () => {
      // Shapla Weaves (assigned to nobody) with its campaign still live, before its results.
      const state = withRunsAt(buildCheckpoint('meta_connected'), 'org-shapla-weaves', 'live');
      await startWith(state, TANVIR);
      expect((await listPublishingQueue()).map((item) => item.organisation.id)).toEqual([KANCHAN]);
      await startWith(state, NUSRAT);
      expect((await listPublishingQueue()).map((item) => item.organisation.id).sort()).toEqual([
        KANCHAN,
        'org-shapla-weaves',
      ]);
    });
  });

  describe('error cases', () => {
    it('a client is forbidden', async () => {
      await startAt('meta_connected', FARZANA);
      await expect(listPublishingQueue()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('nobody signed in is not_signed_in', async () => {
      await startAt('meta_connected', null);
      await expect(listPublishingQueue()).rejects.toMatchObject({ code: 'not_signed_in' });
    });
  });
});

describe('skipToResults (the demo toolbar)', () => {
  describe('happy paths', () => {
    it('a live campaign gets the story’s results, the same as recordResults', async () => {
      await startAt('meta_connected', TANVIR);
      const campaign = await publishCampaign({ runId: await runId() });
      expect(await countCampaignsAwaitingResults()).toBe(1);
      await skipToResults();
      expect(await getCampaignMetrics(campaign.id)).toMatchObject({
        spend: 2_845_000,
        impressions: 182_400,
        clicks: 3_720,
        messages: 214,
      });
      expect((await getCurrentRun(KANCHAN))?.stage).toBe('results');
      expect(await countCampaignsAwaitingResults()).toBe(0);
    });
  });

  describe('edge cases', () => {
    it('needs no signed-in persona, like Reset demo', async () => {
      await startAt('meta_connected', TANVIR);
      await publishCampaign({ runId: await runId() });
      await signOut();
      await skipToResults();
      expect(await countCampaignsAwaitingResults()).toBe(0);
    });

    it('Shapla Weaves’ live campaign already has its results, so nothing waits at start', async () => {
      await startAt('start');
      expect(await countCampaignsAwaitingResults()).toBe(0);
    });
  });

  describe('error cases', () => {
    it('nothing waiting is invalid_transition, and a second skip changes nothing', async () => {
      await startAt('results_in', TANVIR);
      const before = readState();
      await expect(skipToResults()).rejects.toMatchObject({ code: 'invalid_transition' });
      expect(readState()).toEqual(before);
    });
  });
});
