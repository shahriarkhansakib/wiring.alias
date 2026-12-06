import { type CheckpointId, type DemoState, DemoStateSchema, formatBdt } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import { createStartState } from '@/mocks/start-state';
import { storyScript } from '@/mocks/story-script';
import { buildCheckpoint, CHECKPOINT_IDS } from './checkpoints';
import { DemoError } from './errors';

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';

// ── Consistency (A1): unique ids and references that resolve ─────────────────────────────────

function duplicates(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

/**
 * Every problem with the state's internal consistency, as readable sentences. An empty list means
 * every id is unique within its collection and every reference points at a record that exists.
 */
function consistencyProblems(state: DemoState): string[] {
  const problems: string[] = [];
  const idsOf = (records: readonly { id: string }[]) => new Set(records.map((r) => r.id));
  const personaIds = idsOf(state.personas);
  const staffIds = idsOf(state.personas.filter((p) => p.role !== 'client'));
  const orgIds = idsOf(state.organisations);
  const runIds = idsOf(state.runs);
  const conversationIds = idsOf(state.conversations);
  const campaignIds = idsOf(state.campaigns);
  const creativeSetIds = idsOf(state.creativeSets);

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
  ];
  for (const [name, records] of collections) {
    for (const id of duplicates(records.map((r) => r.id)))
      problems.push(`${name}: duplicate id ${id}`);
  }
  for (const id of duplicates(state.metaConnections.map((c) => c.organisationId))) {
    problems.push(`metaConnections: two for ${id}`);
  }
  for (const id of duplicates(state.campaignMetrics.map((m) => m.campaignId))) {
    problems.push(`campaignMetrics: two for ${id}`);
  }

  const check = (ok: boolean, problem: string) => {
    if (!ok) problems.push(problem);
  };
  for (const persona of state.personas) {
    for (const id of persona.organisationIds)
      check(orgIds.has(id), `persona ${persona.id} → org ${id}`);
  }
  for (const org of state.organisations) {
    for (const id of org.assignedStaffIds) check(staffIds.has(id), `org ${org.id} → staff ${id}`);
    check(
      state.metaConnections.some((c) => c.organisationId === org.id),
      `org ${org.id} has no Meta connection record`,
    );
  }
  for (const run of state.runs) check(orgIds.has(run.organisationId), `run ${run.id} → org`);
  for (const c of state.conversations) {
    if (c.organisationId !== null)
      check(orgIds.has(c.organisationId), `conversation ${c.id} → org`);
    if (c.runId !== null) check(runIds.has(c.runId), `conversation ${c.id} → run`);
    if (c.assignedStaffId !== null)
      check(staffIds.has(c.assignedStaffId), `conversation ${c.id} → staff`);
  }
  for (const m of state.messages) {
    check(conversationIds.has(m.conversationId), `message ${m.id} → conversation`);
    if (m.staffId !== null) check(staffIds.has(m.staffId), `message ${m.id} → staff`);
  }
  for (const [name, outputs] of [
    ['brief', state.briefs],
    ['budget plan', state.budgetPlans],
    ['creative set', state.creativeSets],
  ] as const) {
    for (const output of outputs) {
      check(runIds.has(output.runId), `${name} ${output.id} → run`);
      for (const record of output.approvals) {
        check(personaIds.has(record.by), `${name} ${output.id} approval → persona ${record.by}`);
      }
    }
  }
  for (const campaign of state.campaigns) {
    check(runIds.has(campaign.runId), `campaign ${campaign.id} → run`);
    check(orgIds.has(campaign.organisationId), `campaign ${campaign.id} → org`);
    const run = state.runs.find((r) => r.id === campaign.runId);
    check(
      run === undefined || run.organisationId === campaign.organisationId,
      `campaign ${campaign.id}: its organisation is its run's`,
    );
    check(creativeSetIds.has(campaign.creativeSetId), `campaign ${campaign.id} → creative set`);
  }
  for (const m of state.campaignMetrics)
    check(campaignIds.has(m.campaignId), `metrics → campaign ${m.campaignId}`);
  for (const i of state.insights)
    check(campaignIds.has(i.campaignId), `insight ${i.id} → campaign`);
  for (const f of state.knowledgeFacts) check(orgIds.has(f.organisationId), `fact ${f.id} → org`);
  for (const c of state.metaConnections) {
    check(orgIds.has(c.organisationId), `Meta connection → org ${c.organisationId}`);
    if (c.connectedBy !== null) check(personaIds.has(c.connectedBy), `Meta connection → persona`);
  }
  const { personaId, selectedOrganisationId } = state.session;
  if (personaId !== null) check(personaIds.has(personaId), `session → persona ${personaId}`);
  if (selectedOrganisationId !== null) {
    check(orgIds.has(selectedOrganisationId), `session → org ${selectedOrganisationId}`);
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
      expect(generated.map((b) => b.id)).toEqual(['brief-2', 'brief-3']);
    });
  });

  describe('error cases', () => {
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

    it('the error is a DemoError', () => {
      expect(() => buildCheckpoint('nope' as CheckpointId)).toThrow(DemoError);
    });
  });
});
