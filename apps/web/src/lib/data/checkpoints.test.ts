import { type CheckpointId, type DemoState, DemoStateSchema, formatBdt } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import { FARZANA_EMAIL, TANVIR_EMAIL } from '@/mocks/personas';
import { createStartState } from '@/mocks/start-state';
import { storyScript } from '@/mocks/story-script';
import { canSeeOrganisation, isStaff } from './access';
import { buildCheckpoint, CHECKPOINT_IDS } from './checkpoints';
import {
  applyHandBackConversation,
  applyMarkConversationRead,
  applySendMessage,
  applyTakeOverConversation,
} from './conversations';
import { DemoError } from './errors';
import { applyStartNextRun } from './runs';
import { applySignIn, applySignOut } from './session';
import { latestOf } from './versions';

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';

// ── Consistency (A1): unique ids and references that resolve ─────────────────────────────────

function duplicates(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

type ProblemReporter = (ok: boolean, problem: string) => void;

type IdSets = {
  personaIds: Set<string>;
  staffIds: Set<string>;
  orgIds: Set<string>;
  runIds: Set<string>;
  conversationIds: Set<string>;
  campaignIds: Set<string>;
  creativeSetIds: Set<string>;
  publishedPostIds: Set<string>;
};

function collectDuplicateProblems(state: DemoState, problems: string[]): void {
  const collections: [string, readonly { id: string }[]][] = [
    ['personas', state.personas],
    ['organisations', state.organisations],
    ['runs', state.runs],
    ['conversations', state.conversations],
    ['messages', state.messages],
    ['briefs', state.briefs],
    ['budgetPlans', state.budgetPlans],
    ['creativeSets', state.creativeSets],
    ['creatives', state.creativeSets.flatMap((set) => set.creatives)],
    ['campaigns', state.campaigns],
    ['insights', state.insights],
    ['knowledgeFacts', state.knowledgeFacts],
    ['publishedPosts', state.publishedPosts],
  ];
  for (const [name, records] of collections) {
    for (const id of duplicates(records.map((r) => r.id))) {
      problems.push(`${name}: duplicate id ${id}`);
    }
  }
  const keyedPairs: [string, readonly string[]][] = [
    ['metaConnections: two for', state.metaConnections.map((c) => c.organisationId)],
    ['clientFacts: duplicate for org', state.clientFacts.map((f) => f.organisationId)],
    ['campaignMetrics: two for', state.campaignMetrics.map((m) => m.campaignId)],
    ['postAnalytics: duplicate for post', state.postAnalytics.map((a) => a.postId)],
    [
      'conversationReads: duplicate pair',
      state.conversationReads.map((r) => `${r.conversationId}::${r.staffId}`),
    ],
  ];
  for (const [prefix, keys] of keyedPairs) {
    for (const key of duplicates(keys)) problems.push(`${prefix} ${key}`);
  }
}

function collectConversationProblems(
  state: DemoState,
  ids: IdSets,
  check: ProblemReporter,
  problems: string[],
): void {
  const openIntakes = state.conversations.filter((c) => c.organisationId === null);
  check(openIntakes.length <= 1, 'conversations: multiple open visitor intakes');
  const orgConvs = state.conversations
    .map((c) => c.organisationId)
    .filter((id): id is string => id !== null);
  for (const orgId of duplicates(orgConvs)) {
    problems.push(`conversations: duplicate for org ${orgId}`);
  }
  for (const c of state.conversations) {
    if (c.organisationId !== null) {
      check(ids.orgIds.has(c.organisationId), `conversation ${c.id} → org`);
    } else {
      check(c.runId === null, `conversation ${c.id}: visitor intake has runId`);
    }
    if (c.runId !== null) {
      check(ids.runIds.has(c.runId), `conversation ${c.id} → run`);
      const run = state.runs.find((r) => r.id === c.runId);
      check(
        run === undefined || run.organisationId === c.organisationId,
        `conversation ${c.id}: runId org mismatch`,
      );
    }
    if (c.assignedStaffId !== null) {
      check(ids.staffIds.has(c.assignedStaffId), `conversation ${c.id} → staff`);
    }
    if (c.state === 'staff_handling') {
      const assigned = state.personas.find((p) => p.id === c.assignedStaffId);
      const canHandle =
        assigned !== undefined &&
        isStaff(assigned) &&
        (c.organisationId === null || canSeeOrganisation(state, assigned, c.organisationId));
      check(
        c.assignedStaffId !== null && canHandle,
        `conversation ${c.id}: staff_handling requires visible staff assignedStaffId`,
      );
    } else {
      check(
        c.assignedStaffId === null,
        `conversation ${c.id}: ${c.state} requires assignedStaffId null`,
      );
    }
  }
  for (const m of state.messages) {
    check(ids.conversationIds.has(m.conversationId), `message ${m.id} → conversation`);
    if (m.staffId !== null) check(ids.staffIds.has(m.staffId), `message ${m.id} → staff`);
    if (m.author === 'staff') {
      check(m.staffId !== null, `message ${m.id}: staff message missing staffId`);
    } else {
      check(m.staffId === null, `message ${m.id}: non-staff message has staffId`);
    }
  }
  for (const r of state.conversationReads) {
    check(
      ids.conversationIds.has(r.conversationId),
      `conversationRead → conversation ${r.conversationId}`,
    );
    check(ids.staffIds.has(r.staffId), `conversationRead → staff ${r.staffId}`);
  }
}

function collectRunAndStageProblems(state: DemoState, ids: IdSets, check: ProblemReporter): void {
  for (const org of state.organisations) {
    const orgRuns = state.runs
      .filter((r) => r.organisationId === org.id)
      .sort((a, b) => a.number - b.number);
    check(
      orgRuns.every((r, i) => r.number === i + 1),
      `org ${org.id}: run numbers not contiguous 1..${orgRuns.length}`,
    );
  }
  for (const [name, outputs] of [
    ['brief', state.briefs],
    ['budget plan', state.budgetPlans],
    ['creative set', state.creativeSets],
  ] as const) {
    for (const output of outputs) {
      check(ids.runIds.has(output.runId), `${name} ${output.id} → run`);
      for (const record of output.approvals) {
        check(
          ids.personaIds.has(record.by),
          `${name} ${output.id} approval → persona ${record.by}`,
        );
      }
    }
  }
  for (const run of state.runs) {
    check(ids.orgIds.has(run.organisationId), `run ${run.id} → org`);
    for (const [kind, list] of [
      ['brief', state.briefs],
      ['budgetPlan', state.budgetPlans],
      ['creativeSet', state.creativeSets],
    ] as const) {
      const versions = list
        .filter((item) => item.runId === run.id)
        .sort((a, b) => a.version - b.version);
      check(
        versions.every((v, i) => v.version === i + 1),
        `run ${run.id}: ${kind} versions not sequential`,
      );
      check(
        versions.slice(0, -1).every((v) => v.status === 'changes_requested'),
        `run ${run.id}: earlier ${kind} version not changes_requested`,
      );
    }
    const briefs = state.briefs.filter((b) => b.runId === run.id);
    const plans = state.budgetPlans.filter((p) => p.runId === run.id);
    const sets = state.creativeSets.filter((s) => s.runId === run.id);
    const latestBrief = latestOf(state.briefs, run.id);
    const latestPlan = latestOf(state.budgetPlans, run.id);
    const latestSet = latestOf(state.creativeSets, run.id);
    const runCampaigns = state.campaigns.filter((c) => c.runId === run.id);
    const meta = state.metaConnections.find((m) => m.organisationId === run.organisationId);
    const allApproved =
      latestBrief?.status === 'approved' &&
      latestPlan?.status === 'approved' &&
      latestSet?.status === 'approved';

    switch (run.stage) {
      case 'intake':
        check(
          briefs.length === 0 &&
            plans.length === 0 &&
            sets.length === 0 &&
            runCampaigns.length === 0,
          `run ${run.id} at intake still has outputs`,
        );
        break;
      case 'brief':
        check(
          briefs.length >= 1 &&
            latestBrief?.status !== 'approved' &&
            plans.length === 0 &&
            sets.length === 0 &&
            runCampaigns.length === 0,
          `run ${run.id} at brief invalid outputs`,
        );
        break;
      case 'plan':
        check(
          latestBrief?.status === 'approved' &&
            latestPlan?.status !== 'approved' &&
            sets.length === 0 &&
            runCampaigns.length === 0,
          `run ${run.id} at plan invalid outputs`,
        );
        break;
      case 'creatives':
        check(
          latestBrief?.status === 'approved' &&
            latestPlan?.status === 'approved' &&
            latestSet?.status !== 'approved' &&
            runCampaigns.length === 0,
          `run ${run.id} at creatives invalid outputs`,
        );
        break;
      case 'publishing':
        check(
          allApproved && runCampaigns.length === 0,
          `run ${run.id} at publishing invalid outputs`,
        );
        break;
      case 'live':
        check(
          allApproved && meta?.status === 'connected' && runCampaigns.length === 1,
          `run ${run.id} at live invalid outputs`,
        );
        break;
      case 'results': {
        check(
          allApproved && meta?.status === 'connected' && runCampaigns.length === 1,
          `run ${run.id} at results invalid outputs`,
        );
        const [campaign] = runCampaigns;
        if (campaign) {
          check(
            state.campaignMetrics.some((m) => m.campaignId === campaign.id),
            `run ${run.id} at results missing metrics`,
          );
          check(
            state.insights.some((i) => i.campaignId === campaign.id),
            `run ${run.id} at results missing insight`,
          );
        }
        break;
      }
    }
  }
}

function collectCampaignAndPostProblems(
  state: DemoState,
  ids: IdSets,
  check: ProblemReporter,
): void {
  const isPublishedRun = (campaignId: string) => {
    const campaign = state.campaigns.find((c) => c.id === campaignId);
    const run = campaign ? state.runs.find((r) => r.id === campaign.runId) : undefined;
    return run === undefined || run.stage === 'live' || run.stage === 'results';
  };
  for (const campaign of state.campaigns) {
    check(ids.runIds.has(campaign.runId), `campaign ${campaign.id} → run`);
    check(ids.orgIds.has(campaign.organisationId), `campaign ${campaign.id} → org`);
    const run = state.runs.find((r) => r.id === campaign.runId);
    check(
      run === undefined || run.organisationId === campaign.organisationId,
      `campaign ${campaign.id}: its organisation is its run's`,
    );
    check(
      run === undefined || run.stage === 'live' || run.stage === 'results',
      `campaign ${campaign.id}: run stage ${run?.stage} cannot have a campaign`,
    );
    check(ids.creativeSetIds.has(campaign.creativeSetId), `campaign ${campaign.id} → creative set`);
    const set = state.creativeSets.find((s) => s.id === campaign.creativeSetId);
    check(
      set === undefined || (set.runId === campaign.runId && set.status === 'approved'),
      `campaign ${campaign.id} creativeSet mismatch`,
    );
    const plan = latestOf(state.budgetPlans, campaign.runId);
    check(
      plan === null || (plan.status === 'approved' && campaign.budget === plan.total),
      `campaign ${campaign.id} budget mismatches plan`,
    );
  }
  for (const m of state.campaignMetrics) {
    check(ids.campaignIds.has(m.campaignId), `metrics → campaign ${m.campaignId}`);
    check(isPublishedRun(m.campaignId), `metrics ${m.campaignId}: run not live/results`);
  }
  for (const i of state.insights) {
    check(ids.campaignIds.has(i.campaignId), `insight ${i.id} → campaign`);
    check(isPublishedRun(i.campaignId), `insight ${i.id}: run not live/results`);
  }
  for (const post of state.publishedPosts) {
    check(
      ids.campaignIds.has(post.campaignId),
      `publishedPost ${post.id} → campaign ${post.campaignId}`,
    );
    check(
      ids.orgIds.has(post.organisationId),
      `publishedPost ${post.id} → org ${post.organisationId}`,
    );
    const campaign = state.campaigns.find((c) => c.id === post.campaignId);
    check(
      campaign === undefined || campaign.organisationId === post.organisationId,
      `publishedPost ${post.id}: org mismatches campaign`,
    );
  }
  for (const analytics of state.postAnalytics) {
    check(ids.publishedPostIds.has(analytics.postId), `postAnalytics → post ${analytics.postId}`);
    const post = state.publishedPosts.find((p) => p.id === analytics.postId);
    check(
      post === undefined || post.organisationId === analytics.organisationId,
      `postAnalytics ${analytics.postId}: org mismatches post`,
    );
    check(
      post === undefined || post.platform === analytics.platform,
      `postAnalytics ${analytics.postId}: platform mismatches post`,
    );
  }
}

/**
 * Every problem with the state's internal consistency, as readable sentences. An empty list means
 * every id is unique, every reference resolves, and every lifecycle/conversation invariant holds.
 */
function consistencyProblems(state: DemoState): string[] {
  const problems: string[] = [];
  const idsOf = (records: readonly { id: string }[]) => new Set(records.map((r) => r.id));
  const ids: IdSets = {
    personaIds: idsOf(state.personas),
    staffIds: idsOf(state.personas.filter((p) => p.role !== 'client')),
    orgIds: idsOf(state.organisations),
    runIds: idsOf(state.runs),
    conversationIds: idsOf(state.conversations),
    campaignIds: idsOf(state.campaigns),
    creativeSetIds: idsOf(state.creativeSets),
    publishedPostIds: idsOf(state.publishedPosts),
  };
  const check: ProblemReporter = (ok, problem) => {
    if (!ok) problems.push(problem);
  };

  collectDuplicateProblems(state, problems);
  for (const persona of state.personas) {
    for (const id of persona.organisationIds)
      check(ids.orgIds.has(id), `persona ${persona.id} → org ${id}`);
  }
  for (const org of state.organisations) {
    for (const id of org.assignedStaffIds)
      check(ids.staffIds.has(id), `org ${org.id} → staff ${id}`);
    check(
      state.metaConnections.some((c) => c.organisationId === org.id),
      `org ${org.id} has no Meta connection record`,
    );
    check(
      state.clientFacts.some((f) => f.organisationId === org.id),
      `org ${org.id} has no ClientFacts record`,
    );
  }
  for (const f of state.clientFacts) {
    check(ids.orgIds.has(f.organisationId), `clientFacts → org ${f.organisationId}`);
  }
  collectConversationProblems(state, ids, check, problems);
  collectRunAndStageProblems(state, ids, check);
  collectCampaignAndPostProblems(state, ids, check);
  for (const f of state.knowledgeFacts)
    check(ids.orgIds.has(f.organisationId), `fact ${f.id} → org`);
  for (const c of state.metaConnections) {
    check(ids.orgIds.has(c.organisationId), `Meta connection → org ${c.organisationId}`);
    if (c.connectedBy !== null)
      check(ids.personaIds.has(c.connectedBy), `Meta connection → persona`);
  }
  const { personaId, selectedOrganisationId } = state.session;
  if (personaId !== null) check(ids.personaIds.has(personaId), `session → persona ${personaId}`);
  if (selectedOrganisationId !== null) {
    check(ids.orgIds.has(selectedOrganisationId), `session → org ${selectedOrganisationId}`);
  }
  return problems;
}

// ── One expectation helper per checkpoint (A4), from the map's table ─────────────────────────

const kanchanRun = (s: DemoState) => s.runs.find((run) => run.organisationId === KANCHAN);
const runIdOf = (s: DemoState) => kanchanRun(s)?.id;
const briefs = (s: DemoState) => s.briefs.filter((b) => b.runId === runIdOf(s));
const plans = (s: DemoState) => s.budgetPlans.filter((p) => p.runId === runIdOf(s));
const sets = (s: DemoState) => s.creativeSets.filter((c) => c.runId === runIdOf(s));
const campaigns = (s: DemoState) => s.campaigns.filter((c) => c.organisationId === KANCHAN);
const meta = (s: DemoState, org = KANCHAN) =>
  s.metaConnections.find((c) => c.organisationId === org);
const intake = (s: DemoState) => s.conversations.find((c) => c.organisationId === null);
const statuses = (outputs: readonly { version: number; status: string }[]) =>
  outputs.map((o) => `v${o.version} ${o.status}`);

const expectAt: Record<CheckpointId, (s: DemoState) => void> = {
  start(s) {
    expect(s.session).toEqual({ personaId: null, selectedOrganisationId: null });
    expect(
      s.conversations.some((c) => c.organisationId === KANCHAN || c.organisationId === null),
    ).toBe(false);
    expect(kanchanRun(s)).toBeUndefined();
    const catering = s.conversations.find((c) => c.organisationId === CATERING);
    expect(catering?.state).toBe('waiting_for_staff');
    expect(s.runs.some((run) => run.organisationId === CATERING)).toBe(false);
    expect(meta(s, CATERING)?.status).toBe('not_connected');
    expect(s.runs.find((run) => run.organisationId === SHAPLA)?.stage).toBe('results');
    expect(s.campaigns.find((c) => c.organisationId === SHAPLA)?.status).toBe('live');
    expect(meta(s, SHAPLA)?.status).toBe('connected');
    expect(s.organisations.find((o) => o.id === SHAPLA)?.assignedStaffIds).toEqual([]);
  },
  intake_in_progress(s) {
    const conversation = intake(s);
    expect(conversation?.state).toBe('ai_handling');
    const messages = s.messages.filter((m) => m.conversationId === conversation?.id);
    expect(messages.filter((m) => m.author === 'client')).toHaveLength(2);
    expect(messages.at(-1)?.author).toBe('ai');
    expect(messages.at(-1)?.quickReplies.length).toBeGreaterThan(0);
    expect(kanchanRun(s)).toBeUndefined();
  },
  brief_in_staff_review(s) {
    expect(kanchanRun(s)).toMatchObject({ number: 1, stage: 'brief' });
    expect(statuses(briefs(s))).toEqual(['v1 staff_review']);
    expect(s.conversations.find((c) => c.organisationId === KANCHAN)?.runId).toBe(runIdOf(s));
    expect(intake(s)).toBeUndefined();
  },
  brief_in_client_review(s) {
    expect(statuses(briefs(s))).toEqual(['v1 client_review']);
    expect(briefs(s)[0]?.approvals.map((a) => `${a.side} ${a.decision}`)).toEqual([
      'staff approved',
    ]);
  },
  brief_approved(s) {
    expect(statuses(briefs(s))).toEqual(['v1 changes_requested', 'v2 approved']);
    expect(briefs(s)[0]?.approvals.at(-1)?.comment).toBe('Add cookie boxes for Eid gifts');
    expect(briefs(s)[1]?.offer).toContain('cookie boxes for Eid gifts');
    expect(kanchanRun(s)?.stage).toBe('plan');
    expect(plans(s)).toEqual([]);
  },
  plan_in_client_review(s) {
    expect(statuses(plans(s))).toEqual(['v1 client_review']);
    const plan = plans(s)[0];
    expect(plan?.total).toBe(3_000_000);
    expect(plan?.allocations).toEqual([
      { placement: 'facebook_feed', amount: 1_500_000 },
      { placement: 'instagram_feed', amount: 900_000 },
      { placement: 'stories', amount: 600_000 },
    ]);
    expect(plan?.expectedResults.messages).toEqual({ low: 150, high: 250 });
  },
  plan_approved(s) {
    expect(statuses(plans(s))).toEqual(['v1 approved']);
    expect(kanchanRun(s)?.stage).toBe('creatives');
    expect(sets(s)).toEqual([]);
  },
  creatives_in_client_review(s) {
    expect(statuses(sets(s))).toEqual(['v1 client_review']);
    expect(sets(s)[0]?.creatives.map((c) => c.placement)).toEqual([
      'feed',
      'feed',
      'story',
      'story',
    ]);
  },
  creatives_approved(s) {
    expect(statuses(sets(s))).toEqual(['v1 approved']);
    expect(kanchanRun(s)?.stage).toBe('publishing');
    expect(meta(s)?.status).toBe('not_connected');
    expect(campaigns(s)).toEqual([]);
  },
  meta_connected(s) {
    expect(meta(s)).toMatchObject({
      status: 'connected',
      adAccountName: 'Kanchan Bake House Ads',
      connectedBy: 'persona-farzana',
    });
    expect(kanchanRun(s)?.stage).toBe('publishing');
    expect(campaigns(s)).toEqual([]);
  },
  results_in(s) {
    const [campaign] = campaigns(s);
    expect(campaign?.status).toBe('live');
    expect(kanchanRun(s)?.stage).toBe('results');
    const metrics = s.campaignMetrics.find((m) => m.campaignId === campaign?.id);
    expect(metrics).toMatchObject({
      spend: 2_845_000,
      impressions: 182_400,
      clicks: 3_720,
      messages: 214,
    });
    if (!metrics) return;
    // The story's derived numbers: CTR 2.04%, CPC ৳7.65.
    expect(((metrics.clicks / metrics.impressions) * 100).toFixed(2)).toBe('2.04');
    expect(formatBdt(Math.round(metrics.spend / metrics.clicks))).toBe('৳7.65');
    expect(s.insights.some((insight) => insight.campaignId === campaign?.id)).toBe(true);
    const facts = s.knowledgeFacts.filter((f) => f.organisationId === KANCHAN);
    expect(facts.map((f) => f.source)).toEqual(['chat', 'brief', 'campaign', 'campaign']);
  },
};

describe('demo checkpoints', () => {
  describe('happy paths', () => {
    it.each(CHECKPOINT_IDS)('%s passes DemoStateSchema', (id) => {
      expect(DemoStateSchema.safeParse(buildCheckpoint(id)).success).toBe(true);
    });

    it.each(CHECKPOINT_IDS)('%s matches its row in the screen map', (id) => {
      expectAt[id](buildCheckpoint(id));
    });

    it.each(CHECKPOINT_IDS)('%s has unique ids and every reference resolves', (id) => {
      expect(consistencyProblems(buildCheckpoint(id))).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('replaying the story twice gives byte-identical state', () => {
      for (const id of CHECKPOINT_IDS) {
        expect(JSON.stringify(buildCheckpoint(id))).toBe(JSON.stringify(buildCheckpoint(id)));
      }
    });

    it('start equals the start fixtures', () => {
      expect(buildCheckpoint('start')).toEqual(createStartState());
    });

    it('the story script has one marker per checkpoint, in story order', () => {
      const markers = storyScript.flatMap((entry) =>
        'checkpoint' in entry ? [entry.checkpoint] : [],
      );
      expect(markers).toEqual(CHECKPOINT_IDS);
    });

    it('every checkpoint is a later state than the one before (the clock only moves on)', () => {
      const clocks = CHECKPOINT_IDS.map((id) => Date.parse(buildCheckpoint(id).clock));
      for (let i = 1; i < clocks.length; i += 1) {
        expect(clocks[i]).toBeGreaterThanOrEqual(clocks[i - 1] ?? 0);
      }
    });

    it('every time is written in Dhaka time with a +06:00 offset', () => {
      const json = JSON.stringify(buildCheckpoint('results_in'));
      const times = json.match(/\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})/g) ?? [];
      expect(times.length).toBeGreaterThan(0);
      expect(times.every((time) => time.endsWith('+06:00'))).toBe(true);
    });

    it('generated ids never take the readable fixture-id shape', () => {
      const fixtureIds = new Set(
        Object.values(createStartState())
          .filter(Array.isArray)
          .flat()
          .map((record: { id?: string }) => record.id),
      );
      const generated = buildCheckpoint('results_in').briefs.filter((b) => !fixtureIds.has(b.id));
      expect(generated.map((b) => b.id)).toEqual(['brief-5', 'brief-6']);
    });

    it('seed-only check: every seeded ClientFacts.companyName matches organisation.name', () => {
      const start = createStartState();
      for (const org of start.organisations) {
        const facts = start.clientFacts.find((item) => item.organisationId === org.id);
        expect(facts?.companyName).toBe(org.name);
      }
    });

    it('preserves integrity after real takeover, read, reply, handback, and second-run transitions', () => {
      let state = applySignIn(buildCheckpoint('results_in'), { email: TANVIR_EMAIL });
      state = applyMarkConversationRead(state, { conversationId: 'conversation-kanchan-catering' });
      state = applyTakeOverConversation(state, { conversationId: 'conversation-kanchan-catering' });
      state = applySendMessage(state, {
        conversationId: 'conversation-kanchan-catering',
        text: 'Taking a closer look now.',
      });
      state = applyHandBackConversation(state, {
        conversationId: 'conversation-kanchan-catering',
      });
      state = applySignIn(state, { email: FARZANA_EMAIL });
      state = applyStartNextRun(state, { organisationId: KANCHAN });
      state = applySignOut(state);
      expect(consistencyProblems(state)).toEqual([]);
    });
  });

  describe('error cases', () => {
    function expectSingleInvariantFailure(
      base: DemoState,
      mutate: (valid: DemoState) => DemoState,
      expectedRule: string,
    ) {
      expect(consistencyProblems(base)).toEqual([]);
      const problems = consistencyProblems(mutate(base));
      expect(problems.length).toBeGreaterThan(0);
      expect(problems).toContain(expectedRule);
    }

    it('an unknown checkpoint id throws invalid_input', () => {
      expect(() => buildCheckpoint('campaign_live' as CheckpointId)).toThrowError(
        expect.objectContaining({ code: 'invalid_input' }),
      );
    });

    it('the consistency check reports a dangling reference and a duplicate id', () => {
      const state = buildCheckpoint('brief_in_staff_review');
      const broken: DemoState = {
        ...state,
        runs: [...state.runs, { ...(state.runs[0] as DemoState['runs'][number]) }],
        messages: state.messages.map((m, i) =>
          i === 0 ? { ...m, conversationId: 'conversation-404' } : m,
        ),
      };
      const problems = consistencyProblems(broken);
      expect(problems.some((p) => p.startsWith('runs: duplicate id'))).toBe(true);
      expect(problems.some((p) => p.includes('→ conversation'))).toBe(true);
    });

    it('catches duplicate publishedPosts, clientFacts, and conversationReads entries', () => {
      const base = buildCheckpoint('start');
      const firstPost = base.publishedPosts[0];
      const firstFact = base.clientFacts[0];
      if (!firstPost || !firstFact) throw new Error('Expected start fixture post and clientFacts');
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          publishedPosts: [...s.publishedPosts, { ...firstPost }],
        }),
        'publishedPosts: duplicate id post-shapla-1',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          clientFacts: [...s.clientFacts, { ...firstFact }],
        }),
        `clientFacts: duplicate for org ${firstFact.organisationId}`,
      );
      const withRead = applyMarkConversationRead(applySignIn(base, { email: TANVIR_EMAIL }), {
        conversationId: 'conversation-kanchan-catering',
      });
      const cateringRead = withRead.conversationReads.find(
        (r) =>
          r.conversationId === 'conversation-kanchan-catering' && r.staffId === 'persona-tanvir',
      );
      if (!cateringRead) throw new Error('Expected Kanchan Catering conversationRead');
      expectSingleInvariantFailure(
        withRead,
        (s) => ({
          ...s,
          conversationReads: [...s.conversationReads, { ...cateringRead }],
        }),
        'conversationReads: duplicate pair conversation-kanchan-catering::persona-tanvir',
      );
    });

    it('catches broken publishedPosts, postAnalytics, clientFacts, and conversationReads references', () => {
      const base = buildCheckpoint('start');
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          publishedPosts: s.publishedPosts.map((p) => ({ ...p, campaignId: 'campaign-404' })),
        }),
        'publishedPost post-shapla-1 → campaign campaign-404',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          publishedPosts: s.publishedPosts.map((p) => ({ ...p, organisationId: KANCHAN })),
        }),
        'publishedPost post-shapla-1: org mismatches campaign',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          postAnalytics: s.postAnalytics.map((a) => ({ ...a, postId: 'post-404' })),
        }),
        'postAnalytics → post post-404',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          postAnalytics: s.postAnalytics.map((a) => ({ ...a, organisationId: KANCHAN })),
        }),
        'postAnalytics post-shapla-1: org mismatches post',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          postAnalytics: s.postAnalytics.map((a) => ({ ...a, platform: 'instagram' as const })),
        }),
        'postAnalytics post-shapla-1: platform mismatches post',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          clientFacts: s.clientFacts.filter((f) => f.organisationId !== KANCHAN),
        }),
        `org ${KANCHAN} has no ClientFacts record`,
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          conversationReads: [
            {
              conversationId: 'conversation-kanchan-catering',
              staffId: 'persona-farzana',
              lastReadAt: s.clock,
            },
          ],
        }),
        'conversationRead → staff persona-farzana',
      );
      expectSingleInvariantFailure(
        base,
        (s) => ({
          ...s,
          conversationReads: [
            {
              conversationId: 'conversation-404',
              staffId: 'persona-tanvir',
              lastReadAt: s.clock,
            },
          ],
        }),
        'conversationRead → conversation conversation-404',
      );
    });

    it('catches non-contiguous run numbers and stage-to-output prerequisite violations', () => {
      const kanchanRun =
        buildCheckpoint('results_in').runs.find((r) => r.organisationId === KANCHAN)?.id ?? '';
      const secondRunState = applyStartNextRun(
        applySignIn(buildCheckpoint('results_in'), { email: FARZANA_EMAIL }),
        { organisationId: KANCHAN },
      );
      const secondRunId =
        secondRunState.runs.find((r) => r.organisationId === KANCHAN && r.number === 2)?.id ?? '';
      expectSingleInvariantFailure(
        secondRunState,
        (s) => ({
          ...s,
          briefs: s.briefs.map((b) =>
            b.runId === kanchanRun && b.version === 2 ? { ...b, runId: secondRunId } : b,
          ),
        }),
        `run ${secondRunId} at intake still has outputs`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('results_in'),
        (s) => ({
          ...s,
          runs: s.runs.map((r) => (r.organisationId === KANCHAN ? { ...r, number: 3 } : r)),
        }),
        `org ${KANCHAN}: run numbers not contiguous 1..1`,
      );
      const briefApprovedState = buildCheckpoint('brief_approved');
      const latestKanchanBriefId =
        briefApprovedState.briefs
          .filter((b) => b.runId === kanchanRun)
          .sort((a, b) => b.version - a.version)[0]?.id ?? '';
      expectSingleInvariantFailure(
        briefApprovedState,
        (s) => ({
          ...s,
          briefs: s.briefs.map((b) =>
            b.id === latestKanchanBriefId ? { ...b, status: 'client_review' as const } : b,
          ),
        }),
        `run ${kanchanRun} at plan invalid outputs`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('creatives_approved'),
        (s) => ({
          ...s,
          creativeSets: s.creativeSets.filter((c) => c.runId !== kanchanRun),
        }),
        `run ${kanchanRun} at publishing invalid outputs`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('results_in'),
        (s) => ({
          ...s,
          metaConnections: s.metaConnections.map((m) =>
            m.organisationId === KANCHAN
              ? {
                  ...m,
                  status: 'not_connected' as const,
                  adAccountName: null,
                  adAccountId: null,
                  pageName: null,
                  connectedAt: null,
                  connectedBy: null,
                }
              : m,
          ),
        }),
        `run ${kanchanRun} at results invalid outputs`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('results_in'),
        (s) => ({
          ...s,
          campaigns: s.campaigns.map((c) =>
            c.organisationId === KANCHAN ? { ...c, creativeSetId: 'creative-set-shapla-1-v1' } : c,
          ),
        }),
        'campaign campaign-2 creativeSet mismatch',
      );
      expectSingleInvariantFailure(
        buildCheckpoint('results_in'),
        (s) => ({
          ...s,
          campaigns: s.campaigns.map((c) =>
            c.organisationId === KANCHAN ? { ...c, budget: 100 } : c,
          ),
        }),
        'campaign campaign-2 budget mismatches plan',
      );
      expectSingleInvariantFailure(
        buildCheckpoint('results_in'),
        (s) => ({
          ...s,
          campaignMetrics: s.campaignMetrics.filter((m) => m.campaignId !== 'campaign-2'),
        }),
        `run ${kanchanRun} at results missing metrics`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('results_in'),
        (s) => ({
          ...s,
          insights: s.insights.filter((i) => i.campaignId !== 'campaign-2'),
        }),
        `run ${kanchanRun} at results missing insight`,
      );
    });

    it('catches conversation, org, run, staff_handling, and message staffId violations', () => {
      const cateringConv = buildCheckpoint('start').conversations[0];
      if (!cateringConv) throw new Error('Expected Kanchan Catering conversation');
      expectSingleInvariantFailure(
        buildCheckpoint('start'),
        (s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.id === 'conversation-kanchan-catering'
              ? { ...c, assignedStaffId: 'persona-tanvir' }
              : c,
          ),
        }),
        'conversation conversation-kanchan-catering: waiting_for_staff requires assignedStaffId null',
      );
      expectSingleInvariantFailure(
        buildCheckpoint('start'),
        (s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.id === 'conversation-shapla' ? { ...c, assignedStaffId: 'persona-nusrat' } : c,
          ),
        }),
        'conversation conversation-shapla: ai_handling requires assignedStaffId null',
      );
      expectSingleInvariantFailure(
        buildCheckpoint('start'),
        (s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.id === 'conversation-shapla' ? { ...c, state: 'staff_handling' as const } : c,
          ),
        }),
        'conversation conversation-shapla: staff_handling requires visible staff assignedStaffId',
      );
      const staffReviewState = buildCheckpoint('brief_in_staff_review');
      const kanchanConvId =
        staffReviewState.conversations.find((c) => c.organisationId === KANCHAN)?.id ?? '';
      expectSingleInvariantFailure(
        staffReviewState,
        (s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.organisationId === KANCHAN ? { ...c, runId: 'run-shapla-1' } : c,
          ),
        }),
        `conversation ${kanchanConvId}: runId org mismatch`,
      );
      const intakeState = buildCheckpoint('intake_in_progress');
      const intakeId = intakeState.conversations.find((c) => c.organisationId === null)?.id ?? '';
      expectSingleInvariantFailure(
        intakeState,
        (s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.organisationId === null ? { ...c, runId: 'run-shapla-1' } : c,
          ),
        }),
        `conversation ${intakeId}: visitor intake has runId`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('start'),
        (s) => ({
          ...s,
          conversations: [...s.conversations, { ...cateringConv, id: 'conversation-catering-dup' }],
        }),
        `conversations: duplicate for org ${CATERING}`,
      );
      expectSingleInvariantFailure(
        buildCheckpoint('start'),
        (s) => ({
          ...s,
          messages: [
            ...s.messages,
            {
              id: 'message-bad-staff',
              conversationId: 'conversation-shapla',
              author: 'staff' as const,
              staffId: null,
              text: 'Missing staffId',
              sentAt: s.clock,
              quickReplies: [],
            },
          ],
        }),
        'message message-bad-staff: staff message missing staffId',
      );
      expectSingleInvariantFailure(
        buildCheckpoint('start'),
        (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === 'message-shapla-1' ? { ...m, staffId: 'persona-nusrat' } : m,
          ),
        }),
        'message message-shapla-1: non-staff message has staffId',
      );
    });

    it('the error is a DemoError', () => {
      expect(() => buildCheckpoint('nope' as CheckpointId)).toThrow(DemoError);
    });
  });
});
