import type {
  Campaign,
  CampaignMetrics,
  ClientOrganisation,
  CreativeSet,
  DemoState,
  Insight,
  InsightSummary,
  MetaConnection,
  Run,
} from '@alias/contracts';
import { addMinutes } from '@/mocks/demo-clock';
import {
  CAMPAIGN_DAYS,
  campaignName,
  insightContent,
  knowledgeAfterResults,
  metricsContent,
} from '@/mocks/scripted-outputs';
import {
  canSeeOrganisation,
  isStaff,
  requireOrganisationAccess,
  requireSignedIn,
  requireStaff,
} from './access';
import { DemoError } from './errors';
import { addKnowledgeFacts } from './knowledge';
import { isMetaConnected, metaConnectionOf } from './meta';
import { copy, findById, nextId, replaceById, tick } from './records';
import { currentRunOf, requireRunAccess, withRunStage } from './runs';
import { simulateWork } from './simulate-work';
import { commit, readState } from './store';
import { latestOf } from './versions';

/**
 * Publishing to Meta, the campaign's (fake) results and the insights agent's analysis.
 */

const MINUTES_PER_DAY = 24 * 60;

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

/**
 * Staff publish the run's approved creatives on the client's own ad account: a live campaign. Needs
 * the client's approval of the creatives and a connected Meta account (D9).
 */
export function applyPublishCampaign(state: DemoState, input: { runId: string }): DemoState {
  const run = requireRunAccess(state, input.runId);
  requireStaff(state, run.organisationId);
  const creativeSet = latestOf(state.creativeSets, run.id);
  if (creativeSet?.status !== 'approved') {
    throw new DemoError(
      'invalid_transition',
      'Publish only after the client approves the creatives.',
    );
  }
  if (!isMetaConnected(state, run.organisationId)) {
    throw new DemoError(
      'meta_not_connected',
      'Waiting for the client to connect Meta: Alias publishes on their own ad account.',
    );
  }
  if (state.campaigns.some((campaign) => campaign.runId === run.id)) {
    throw new DemoError('invalid_transition', 'This run is already published.');
  }
  const plan = latestOf(state.budgetPlans, run.id);
  if (!plan) throw new DemoError('not_found', `Run "${run.id}" has no budget plan.`);

  const { state: ticked, now } = tick(state);
  const campaign: Campaign = {
    id: nextId('campaign', ticked.campaigns),
    runId: run.id,
    organisationId: run.organisationId,
    name: campaignName,
    status: 'live',
    publishedAt: now,
    budget: plan.total,
    creativeSetId: creativeSet.id,
  };
  return withRunStage({ ...ticked, campaigns: [...ticked.campaigns, campaign] }, run, 'live');
}

/**
 * The campaign's results come in: Meta's (fake) metrics for its 14 days, the insights agent's
 * analysis, and what Alias learned. Simulated time passes: the demo clock moves to the end of the
 * campaign if it is earlier. No persona is needed; this stands for Meta and the insights agent.
 */
export function applyRecordResults(state: DemoState, input: { campaignId: string }): DemoState {
  const campaign = findById(state.campaigns, input.campaignId, 'campaign');
  if (campaign.status !== 'live') {
    throw new DemoError('invalid_transition', 'Only a live campaign reports results.');
  }
  if (state.campaignMetrics.some((metrics) => metrics.campaignId === campaign.id)) {
    throw new DemoError('invalid_transition', 'This campaign already has its results.');
  }
  const run = findById(state.runs, campaign.runId, 'run');
  const campaignEnd = addMinutes(campaign.publishedAt, CAMPAIGN_DAYS * MINUTES_PER_DAY);
  const clockAtEnd = Date.parse(state.clock) < Date.parse(campaignEnd) ? campaignEnd : state.clock;
  const { state: ticked, now } = tick({ ...state, clock: clockAtEnd });

  const metrics: CampaignMetrics = {
    campaignId: campaign.id,
    from: campaign.publishedAt,
    to: campaignEnd,
    ...metricsContent,
  };
  const insight: Insight = {
    id: nextId('insight', ticked.insights),
    campaignId: campaign.id,
    ...structuredClone(insightContent),
    createdAt: now,
  };
  const next = withRunStage(
    {
      ...ticked,
      campaignMetrics: [...ticked.campaignMetrics, metrics],
      insights: [...ticked.insights, insight],
    },
    run,
    'results',
  );
  return addKnowledgeFacts(next, campaign.organisationId, knowledgeAfterResults);
}

/** Live campaigns still waiting for their results, in the order they were published. */
function campaignsAwaitingResults(state: DemoState): Campaign[] {
  return state.campaigns.filter(
    (campaign) =>
      campaign.status === 'live' &&
      !state.campaignMetrics.some((metrics) => metrics.campaignId === campaign.id),
  );
}

/**
 * The demo toolbar's **Skip to results**: simulated time jumps to the end of every live campaign
 * that has no results yet, and each one records its results (`applyRecordResults`). A demo tool
 * like Reset demo (D10), so it needs no persona. Nothing waiting is `invalid_transition`.
 */
export function applySkipToResults(state: DemoState): DemoState {
  const waiting = campaignsAwaitingResults(state);
  if (waiting.length === 0) {
    throw new DemoError('invalid_transition', 'No live campaign is waiting for its results.');
  }
  return waiting.reduce(
    (next, campaign) => applyRecordResults(next, { campaignId: campaign.id }),
    state,
  );
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

/** "Publishing…" with the shared delay, then the live campaign. Checks the rules before waiting. */
export async function publishCampaign(input: { runId: string }): Promise<Campaign> {
  applyPublishCampaign(readState(), input);
  await simulateWork('publish');
  const next = commit((state) => applyPublishCampaign(state, input));
  return copy(next.campaigns.find((campaign) => campaign.runId === input.runId) as Campaign);
}

/** Records the campaign's results (see `applyRecordResults`). */
export async function recordResults(input: { campaignId: string }): Promise<void> {
  commit((state) => applyRecordResults(state, input));
}

/** Records the results of every live campaign still waiting for them (the demo toolbar). */
export async function skipToResults(): Promise<void> {
  commit(applySkipToResults);
}

/** Pauses a live campaign or resumes a paused one (before results are recorded). */
export function applyToggleCampaignPause(
  state: DemoState,
  input: { campaignId: string },
): DemoState {
  const campaign = requireCampaignAccess(state, input.campaignId);
  if (campaign.status === 'ended') {
    throw new DemoError('invalid_transition', 'An ended campaign cannot be paused or resumed.');
  }
  const hasMetrics = state.campaignMetrics.some((m) => m.campaignId === campaign.id);
  if (hasMetrics) {
    throw new DemoError(
      'invalid_transition',
      'A campaign whose results are already in cannot be paused or resumed.',
    );
  }
  const nextStatus = campaign.status === 'live' ? 'paused' : 'live';
  return {
    ...state,
    campaigns: replaceById(state.campaigns, { ...campaign, status: nextStatus }),
  };
}

export async function toggleCampaignPause(input: { campaignId: string }): Promise<void> {
  commit((state) => applyToggleCampaignPause(state, input));
}

export type CampaignListItem = {
  campaign: Campaign;
  metrics: CampaignMetrics | null;
};

/** The organisation's campaigns with optional headline metrics, newest first. */
export async function listCampaignsWithMetrics(
  organisationId: string,
): Promise<CampaignListItem[]> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(
    state.campaigns
      .filter((campaign) => campaign.organisationId === organisationId)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .map((campaign) => ({
        campaign,
        metrics: state.campaignMetrics.find((m) => m.campaignId === campaign.id) ?? null,
      })),
  );
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

function requireCampaignAccess(state: DemoState, campaignId: string): Campaign {
  const campaign = findById(state.campaigns, campaignId, 'campaign');
  requireOrganisationAccess(state, campaign.organisationId);
  return campaign;
}

/** The organisation's campaigns, newest first. */
export async function listCampaigns(organisationId: string): Promise<Campaign[]> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(
    state.campaigns
      .filter((campaign) => campaign.organisationId === organisationId)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
  );
}

/** A campaign by id, or `null`. Throws `forbidden` for another organisation's campaign. */
export async function getCampaign(campaignId: string): Promise<Campaign | null> {
  const state = readState();
  if (!state.campaigns.some((campaign) => campaign.id === campaignId)) return null;
  return copy(requireCampaignAccess(state, campaignId));
}

/** The run's campaign, or `null` before it is published. */
export async function getCampaignForRun(runId: string): Promise<Campaign | null> {
  const state = readState();
  requireRunAccess(state, runId);
  return copy(state.campaigns.find((campaign) => campaign.runId === runId) ?? null);
}

/** The campaign's metrics, or `null` before the results are in. CTR and CPC are derived. */
export async function getCampaignMetrics(campaignId: string): Promise<CampaignMetrics | null> {
  const state = readState();
  requireCampaignAccess(state, campaignId);
  return copy(state.campaignMetrics.find((metrics) => metrics.campaignId === campaignId) ?? null);
}

/** The full insight, with the staff-only findings and recommendations (D14). Staff only. */
export async function getInsight(campaignId: string): Promise<Insight | null> {
  const state = readState();
  const campaign = requireCampaignAccess(state, campaignId);
  requireStaff(state, campaign.organisationId);
  return copy(state.insights.find((insight) => insight.campaignId === campaignId) ?? null);
}

/** The client-visible part of the insight: its summary (D14). */
export async function getInsightSummary(campaignId: string): Promise<InsightSummary | null> {
  const state = readState();
  requireSignedIn(state);
  requireCampaignAccess(state, campaignId);
  const insight = state.insights.find((candidate) => candidate.campaignId === campaignId);
  if (!insight) return null;
  const { id, summary, createdAt } = insight;
  return { id, campaignId, summary, createdAt };
}

/** How many live campaigns are waiting for their results: the toolbar's Skip to results. */
export async function countCampaignsAwaitingResults(): Promise<number> {
  return campaignsAwaitingResults(readState()).length;
}

/** One run in the publishing queue: its client, approved creatives, Meta connection, campaign. */
export type PublishingItem = {
  run: Run;
  organisation: ClientOrganisation;
  creativeSet: CreativeSet;
  metaConnection: MetaConnection;
  campaign: Campaign | null;
};

/**
 * The publishing queue (`/admin/publishing`): every current run of a client the staff member may
 * see whose creatives the client approved, oldest run first. A run joins at the publishing stage
 * (blocked until the client connects Meta, D9) and stays while its campaign is live, so the queue
 * can link to it; it leaves when the results are in. Staff only.
 */
export async function listPublishingQueue(): Promise<PublishingItem[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  if (!isStaff(persona)) throw new DemoError('forbidden', 'Only Alias staff publish campaigns.');
  const items: PublishingItem[] = [];
  for (const organisation of state.organisations) {
    if (!canSeeOrganisation(state, persona, organisation.id)) continue;
    const run = currentRunOf(state, organisation.id);
    if (run?.stage !== 'publishing' && run?.stage !== 'live') continue;
    const creativeSet = latestOf(state.creativeSets, run.id);
    if (creativeSet?.status !== 'approved') continue;
    const metaConnection = metaConnectionOf(state, organisation.id);
    const campaign = state.campaigns.find((candidate) => candidate.runId === run.id) ?? null;
    items.push({ run, organisation, creativeSet, metaConnection, campaign });
  }
  items.sort((a, b) => Date.parse(a.run.startedAt) - Date.parse(b.run.startedAt));
  return copy(items);
}

/** Shared by the checkpoint replay: the run's campaign id. */
export function campaignIdOfRun(state: DemoState, runId: string): string {
  const campaign = state.campaigns.find((candidate) => candidate.runId === runId);
  if (!campaign) throw new DemoError('not_found', `Run "${runId}" has no campaign.`);
  return campaign.id;
}
