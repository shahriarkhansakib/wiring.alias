import type { RunStage } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { AuditLogEntry, AuditLogPort } from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors.js';
import type { UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import type { PublishingRepositoryPort } from '../domain/ports.js';
import type {
  CampaignMetricsSnapshotRecord,
  MetaConnectionRecord,
  PostAnalyticsRecord,
  PublishedCampaignRecord,
  PublishedPostRecord,
  PublishingQueueItemRecord,
} from '../domain/types.js';
import { buildResultsSummary, calculateEngagementRate, periodsOverlap } from '../domain/types.js';
import { createPublishingUseCases } from './use-cases.js';

const ORG_ID = '01900000-0000-7000-8000-000000000001';
const OTHER_ORG_ID = '01900000-0000-7000-8000-000000000099';
const CAMPAIGN_ID = '01900000-0000-7000-8000-000000000002';
const CREATIVE_SET_ID = '01900000-0000-7000-8000-000000000003';
const STAFF_ID = '01900000-0000-7000-8000-000000000010';
const OWNER_ID = '01900000-0000-7000-8000-000000000011';
const MEMBER_ID = '01900000-0000-7000-8000-000000000012';

function makeIdentity(userId: string): AuthenticatedIdentity {
  return {
    userId,
    sessionId: `sess-${userId}`,
    email: `${userId}@example.com`,
    name: userId,
    emailVerified: true,
    mfaEnabled: false,
  };
}

function createHarness(options?: {
  creativeStatus?: string | null;
  initialStage?: RunStage;
  approvedPlan?: { id: string; totalPoisha: number } | null;
  queueItems?: PublishingQueueItemRecord[];
}) {
  let meta: MetaConnectionRecord | null = null;
  let campaignStage: RunStage = options?.initialStage ?? 'publishing';
  const campaigns: PublishedCampaignRecord[] = [];
  const posts: PublishedPostRecord[] = [];
  const metrics: CampaignMetricsSnapshotRecord[] = [];
  const analytics: PostAnalyticsRecord[] = [];
  const auditEntries: AuditLogEntry[] = [];
  const auditLog: AuditLogPort = {
    append: vi.fn(async (entry: AuditLogEntry) => {
      auditEntries.push(entry);
    }),
  };

  const unitOfWork: UnitOfWork = {
    async runInTransaction(fn) {
      return fn({} as never);
    },
    async runWithAdvisoryLock(_key, fn) {
      return fn({} as never);
    },
  };

  const roleByUser = new Map<string, 'platform_staff' | 'owner' | 'member'>([
    [STAFF_ID, 'platform_staff'],
    [OWNER_ID, 'owner'],
    [MEMBER_ID, 'member'],
  ]);

  const authorizationEngine = {
    async authorizeOrganisation(identity: AuthenticatedIdentity, organisationId: string) {
      if (organisationId === OTHER_ORG_ID) {
        throw new NotFoundError('Organisation not found');
      }
      return {
        organisationId,
        actorUserId: identity.userId,
        accessRole: roleByUser.get(identity.userId) ?? 'member',
        permission: 'organisation:publishing:read',
      } as OrganisationScope;
    },
    async requirePlatformAccess(identity: AuthenticatedIdentity) {
      if (roleByUser.get(identity.userId) !== 'platform_staff') {
        throw new ForbiddenError('Staff only');
      }
      return {} as never;
    },
    async resolveAccessContext(identity: AuthenticatedIdentity) {
      return {
        principalType: roleByUser.get(identity.userId) === 'platform_staff' ? 'admin' : 'customer',
      } as never;
    },
    async findAccessibleOrganisationIds(identity: AuthenticatedIdentity) {
      return roleByUser.get(identity.userId) === 'platform_staff' ? [ORG_ID] : [];
    },
  } as unknown as AuthorizationEnginePort;

  const repo: PublishingRepositoryPort = {
    async findMetaConnectionByOrganisation(orgId) {
      return meta && meta.organisationId === orgId ? meta : null;
    },
    async upsertMetaConnection(input) {
      const now = new Date();
      meta = { ...input, createdAt: now, updatedAt: now };
      return meta;
    },
    async findPublishedCampaignByCampaignId(orgId, campaignId) {
      return (
        campaigns.find((c) => c.organisationId === orgId && c.campaignId === campaignId) ?? null
      );
    },
    async listPublishedCampaigns() {
      return [...campaigns];
    },
    async listPublishingQueue(organisationIds, pagination) {
      const items = (options?.queueItems ?? []).filter((item) =>
        organisationIds.includes(item.organisation.id),
      );
      const start = (pagination.page - 1) * pagination.limit;
      return {
        items: items.slice(start, start + pagination.limit),
        total: items.length,
      };
    },
    async updatePublishedCampaignStatus(orgId, campaignId, expectedStatuses, nextStatus) {
      const row = campaigns.find(
        (c) =>
          c.organisationId === orgId &&
          c.campaignId === campaignId &&
          expectedStatuses.includes(c.status),
      );
      if (!row) return null;
      row.status = nextStatus;
      row.updatedAt = new Date();
      return row;
    },
    async createPublishedCampaign(input) {
      if (campaigns.some((c) => c.campaignId === input.campaignId)) {
        throw new ConflictError('This campaign has already been published.');
      }
      const now = new Date();
      const row = { ...input, createdAt: now, updatedAt: now };
      campaigns.push(row);
      return row;
    },
    async createPublishedPost(input) {
      const now = new Date();
      const row = { ...input, createdAt: now, updatedAt: now };
      posts.push(row);
      return row;
    },
    async listPublishedPostsByOrganisation(orgId, campaignId) {
      return posts.filter(
        (p) => p.organisationId === orgId && (!campaignId || p.campaignId === campaignId),
      );
    },
    async findPublishedPostById(orgId, postId) {
      return posts.find((p) => p.organisationId === orgId && p.id === postId) ?? null;
    },
    async createMetricsSnapshot(input) {
      if (
        metrics.some(
          (m) =>
            m.campaignId === input.campaignId &&
            m.periodFrom.getTime() === input.periodFrom.getTime() &&
            m.periodTo.getTime() === input.periodTo.getTime(),
        )
      ) {
        throw new ConflictError('Metrics for this campaign and period already exist.');
      }
      const now = new Date();
      const row = { ...input, createdAt: now, updatedAt: now };
      metrics.push(row);
      return row;
    },
    async listMetricsByCampaign(orgId, campaignId) {
      return metrics.filter((m) => m.organisationId === orgId && m.campaignId === campaignId);
    },
    async upsertPostAnalytics(input) {
      const now = new Date();
      const existingIdx = analytics.findIndex((a) => a.postId === input.postId);
      const row: PostAnalyticsRecord = {
        ...input,
        platform: 'facebook',
        createdAt: now,
        updatedAt: now,
      };
      if (existingIdx >= 0) analytics[existingIdx] = row;
      else analytics.push(row);
      return row;
    },
    async listPostAnalyticsByOrganisation(orgId, platform) {
      return analytics.filter(
        (a) => a.organisationId === orgId && (!platform || a.platform === platform),
      );
    },
    async findPostAnalyticsByPostId(orgId, postId) {
      return analytics.find((a) => a.organisationId === orgId && a.postId === postId) ?? null;
    },
    async updateMetricsSnapshot(input) {
      const index = metrics.findIndex(
        (m) =>
          m.organisationId === input.organisationId &&
          m.campaignId === input.campaignId &&
          m.id === input.id,
      );
      const current = metrics[index];
      if (!current) return null;
      const row = { ...current, ...input, updatedAt: new Date(current.updatedAt.getTime() + 1) };
      metrics[index] = row;
      return row;
    },
    async deleteMetricsSnapshot(orgId, campaignId, id) {
      const index = metrics.findIndex(
        (m) => m.organisationId === orgId && m.campaignId === campaignId && m.id === id,
      );
      if (index < 0) return false;
      metrics.splice(index, 1);
      return true;
    },
  };

  const useCases = createPublishingUseCases({
    unitOfWork,
    authorizationEngine,
    publishingRepository: repo,
    auditLog,
    findCampaignInOrganisation: async (_scope, campaignId) =>
      campaignId === CAMPAIGN_ID
        ? { id: campaignId, name: 'Eid Launch', stage: campaignStage }
        : null,
    updateCampaignStage: async (_scope, campaignId, stage, _tx, expectedStages) => {
      if (campaignId !== CAMPAIGN_ID) return null;
      if (expectedStages && !expectedStages.includes(campaignStage)) return null;
      campaignStage = stage;
      return { id: campaignId, stage: campaignStage };
    },
    findCreativeSetStatus: async () =>
      options?.creativeStatus === undefined ? 'approved' : options.creativeStatus,
    findApprovedBudgetPlan: async () =>
      options?.approvedPlan === undefined
        ? { id: '01900000-0000-7000-8000-000000000004', totalPoisha: 3000000 }
        : options.approvedPlan,
  });

  return { useCases, analytics, auditEntries, getStage: () => campaignStage };
}

describe('publishing use cases', () => {
  describe('happy paths', () => {
    it('allows owner to connect Meta, staff to publish using approved plan budget, advance stages, audit, and redact insights for clients (D14)', async () => {
      const { useCases, auditEntries, getStage } = createHarness({
        creativeStatus: 'approved',
        initialStage: 'publishing',
        approvedPlan: { id: 'plan-1', totalPoisha: 4200000 },
      });
      const owner = makeIdentity(OWNER_ID);
      const staff = makeIdentity(STAFF_ID);

      const connected = await useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla Ads',
        adAccountId: 'act_1000000001',
        pageName: 'Shapla Weaves',
      });
      expect(connected.status).toBe('connected');

      const published = await useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
        creativeSetId: CREATIVE_SET_ID,
        name: 'Eid Launch',
      });
      expect(published.status).toBe('live');
      expect(published.budgetPoisha).toBe(4200000);
      expect(getStage()).toBe('live');

      await useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, {
        periodFrom: '2026-04-01T00:00:00.000Z',
        periodTo: '2026-04-14T00:00:00.000Z',
        spendPoisha: 400000,
        impressions: 1000,
        clicks: 50,
        messages: 10,
      });
      expect(getStage()).toBe('results');

      // Subsequent metrics period keeps stage at results.
      await useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, {
        periodFrom: '2026-04-15T00:00:00.000Z',
        periodTo: '2026-04-28T00:00:00.000Z',
        spendPoisha: 200000,
        impressions: 500,
        clicks: 25,
        messages: 5,
      });
      expect(getStage()).toBe('results');

      await useCases.disconnectMeta(owner, ORG_ID);

      expect(auditEntries.map((entry) => entry.action)).toEqual([
        'publishing.meta_connected',
        'publishing.campaign_published',
        'publishing.results_recorded',
        'publishing.results_recorded',
        'publishing.meta_disconnected',
      ]);

      const staffInsights = await useCases.listCampaignInsights(staff, ORG_ID, CAMPAIGN_ID);
      expect(staffInsights).toHaveLength(2);
      // Nothing invented: the lists stay empty until a real analysis fills them.
      expect(staffInsights[0]).toMatchObject({ findings: [], recommendations: [] });

      const clientInsights = await useCases.listCampaignInsights(owner, ORG_ID, CAMPAIGN_ID);
      expect(clientInsights[0]).not.toHaveProperty('findings');
      expect(clientInsights[0]).not.toHaveProperty('recommendations');

      const insightId = clientInsights[0]?.id ?? '';
      const clientById = await useCases.getCampaignInsight(owner, ORG_ID, CAMPAIGN_ID, insightId);
      expect(clientById).not.toHaveProperty('findings');
      expect(clientById).not.toHaveProperty('recommendations');
    });
  });

  describe('edge cases', () => {
    it('treats periods as whole days, both ends included', () => {
      const period = (from: string, to: string) => ({
        periodFrom: new Date(from),
        periodTo: new Date(to),
      });
      const firstHalf = period('2026-04-01T00:00:00.000Z', '2026-04-14T00:00:00.000Z');
      const nextDay = period('2026-04-15T00:00:00.000Z', '2026-04-28T00:00:00.000Z');
      const sameDay = period('2026-04-14T12:00:00.000Z', '2026-04-28T00:00:00.000Z');
      const inside = period('2026-04-05T00:00:00.000Z', '2026-04-05T00:00:00.000Z');
      const around = period('2026-03-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z');
      expect(periodsOverlap(firstHalf, nextDay)).toBe(false);
      expect(periodsOverlap(nextDay, firstHalf)).toBe(false);
      for (const other of [firstHalf, sameDay, inside, around]) {
        expect(periodsOverlap(firstHalf, other)).toBe(true);
        expect(periodsOverlap(other, firstHalf)).toBe(true);
      }
    });

    it('builds a summary without dividing by zero', () => {
      expect(buildResultsSummary({ impressions: 0, clicks: 0, messages: 0 })).toBe(
        'Campaign reached 0 impressions with 0 clicks (0% CTR) and 0 message conversations.',
      );
    });

    it('falls back cleanly when reach or impressions are zero', () => {
      expect(
        calculateEngagementRate({
          impressions: 1000,
          reach: 0,
          likes: 50,
          comments: 0,
          shares: 0,
          clicks: 0,
        }),
      ).toBe(5);
      expect(
        calculateEngagementRate({
          impressions: 0,
          reach: 0,
          likes: 0,
          comments: 0,
          shares: 0,
          clicks: 0,
        }),
      ).toBe(0);
    });
  });

  describe('error cases', () => {
    it('forbids plain members from connecting Meta', async () => {
      const { useCases } = createHarness();
      await expect(
        useCases.connectMeta(makeIdentity(MEMBER_ID), ORG_ID, {
          adAccountName: 'Test',
          adAccountId: 'act_1',
          pageName: 'Page',
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('gates publishing on connected Meta, approved creative set, approved budget plan, and valid stage (409)', async () => {
      const { useCases } = createHarness({
        creativeStatus: 'client_review',
        initialStage: 'publishing',
      });
      const staff = makeIdentity(STAFF_ID);
      const owner = makeIdentity(OWNER_ID);

      await expect(
        useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'Blocked',
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });

      await expect(
        useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'Still blocked',
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      const noPlan = createHarness({
        creativeStatus: 'approved',
        initialStage: 'publishing',
        approvedPlan: null,
      });
      await noPlan.useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });
      await expect(
        noPlan.useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'No plan',
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      // Legacy recovery: stage 'creatives' with approved creatives & plan succeeds and moves directly to 'live'.
      const legacy = createHarness({
        creativeStatus: 'approved',
        initialStage: 'creatives',
        approvedPlan: { id: 'plan-legacy', totalPoisha: 1500000 },
      });
      await legacy.useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });
      const recovered = await legacy.useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
        creativeSetId: CREATIVE_SET_ID,
        name: 'Legacy Recovery',
      });
      expect(recovered.budgetPoisha).toBe(1500000);
      expect(legacy.getStage()).toBe('live');

      // Stage before creatives (e.g. 'plan') is refused with 409.
      const wrongStage = createHarness({
        creativeStatus: 'approved',
        initialStage: 'plan',
      });
      await wrongStage.useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });
      await expect(
        wrongStage.useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'Wrong Stage',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('refuses double publish, results before publish, and double results with 409', async () => {
      const { useCases } = createHarness({ creativeStatus: 'approved' });
      const staff = makeIdentity(STAFF_ID);
      const owner = makeIdentity(OWNER_ID);

      const resultsInput = {
        periodFrom: '2026-04-01T00:00:00.000Z',
        periodTo: '2026-04-14T00:00:00.000Z',
        spendPoisha: 500,
        impressions: 100,
        clicks: 5,
        messages: 1,
      };
      await expect(
        useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, resultsInput),
      ).rejects.toBeInstanceOf(ConflictError);

      await useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });
      await useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
        creativeSetId: CREATIVE_SET_ID,
        name: 'Launch',
      });

      await expect(
        useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'Launch again',
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, resultsInput);
      await expect(
        useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, resultsInput),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('rejects invalid imageUrl and cross-tenant organisation id', async () => {
      const { useCases } = createHarness();
      const staff = makeIdentity(STAFF_ID);

      await expect(
        useCases.createPublishedPost(staff, ORG_ID, CAMPAIGN_ID, {
          platform: 'facebook',
          content: 'Hello',
          imageUrl: 'http://insecure.example.com/a.png',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(useCases.getMetaConnection(staff, OTHER_ORG_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });

  describe('campaign lifecycle and publishing queue', () => {
    it('allows owner and staff to pause/resume even at stage=results, and only staff to end, writing audit logs', async () => {
      const { useCases, auditEntries, getStage } = createHarness({
        creativeStatus: 'approved',
        initialStage: 'publishing',
      });
      const owner = makeIdentity(OWNER_ID);
      const staff = makeIdentity(STAFF_ID);
      const member = makeIdentity(MEMBER_ID);

      await useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla Ads',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });
      await useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
        creativeSetId: CREATIVE_SET_ID,
        name: 'Eid Launch',
      });
      await useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, {
        periodFrom: '2026-04-01T00:00:00.000Z',
        periodTo: '2026-04-14T00:00:00.000Z',
        spendPoisha: 1000,
        impressions: 100,
        clicks: 5,
        messages: 1,
      });
      expect(getStage()).toBe('results');

      // Member cannot pause, resume, or end
      await expect(useCases.pauseCampaign(member, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(useCases.endCampaign(owner, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ForbiddenError,
      );

      // Owner pauses and resumes while stage remains 'results'
      const paused = await useCases.pauseCampaign(owner, ORG_ID, CAMPAIGN_ID);
      expect(paused.status).toBe('paused');
      expect(getStage()).toBe('results');

      await expect(useCases.pauseCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ConflictError,
      );

      const resumed = await useCases.resumeCampaign(owner, ORG_ID, CAMPAIGN_ID);
      expect(resumed.status).toBe('live');
      expect(getStage()).toBe('results');

      await expect(useCases.resumeCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ConflictError,
      );

      // Staff ends; further pause/resume/end fail with 409
      const ended = await useCases.endCampaign(staff, ORG_ID, CAMPAIGN_ID);
      expect(ended.status).toBe('ended');
      await expect(useCases.pauseCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ConflictError,
      );
      await expect(useCases.resumeCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ConflictError,
      );
      await expect(useCases.endCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        ConflictError,
      );

      const actions = auditEntries.map((e) => e.action);
      expect(actions).toContain('publishing.campaign_paused');
      expect(actions).toContain('publishing.campaign_resumed');
      expect(actions).toContain('publishing.campaign_ended');
      expect(actions).toContain('publishing.pause.rejected');
      expect(actions).toContain('publishing.end.rejected');
    });

    it('returns 404 when pausing/resuming/ending an unpublished campaign', async () => {
      const { useCases } = createHarness();
      const staff = makeIdentity(STAFF_ID);
      await expect(useCases.pauseCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(useCases.resumeCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(useCases.endCampaign(staff, ORG_ID, CAMPAIGN_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('computes publishing queue status and missing reasons with pagination for staff only', async () => {
      const startedAt = new Date('2026-04-01T10:00:00.000Z');
      const { useCases } = createHarness({
        queueItems: [
          {
            organisation: { id: ORG_ID, name: 'Shapla' },
            campaign: {
              id: CAMPAIGN_ID,
              number: 1,
              name: 'Ready',
              stage: 'publishing',
              startedAt,
            },
            meta: {
              status: 'connected',
              adAccountName: 'Shapla Ads',
              adAccountId: 'act_1',
              pageName: 'Shapla Page',
            },
            creativeSet: { id: CREATIVE_SET_ID, version: 1, status: 'approved' },
            approvedPlan: {
              id: '01900000-0000-7000-8000-000000000004',
              version: 1,
              totalPoisha: 3000000,
            },
            publishedCampaign: null,
            queueStatus: 'ready_to_publish',
            missing: [],
          },
          {
            organisation: { id: ORG_ID, name: 'Shapla' },
            campaign: {
              id: '01900000-0000-7000-8000-000000000022',
              number: 2,
              name: 'Waiting Meta',
              stage: 'publishing',
              startedAt,
            },
            meta: {
              status: 'not_connected',
              adAccountName: null,
              adAccountId: null,
              pageName: null,
            },
            creativeSet: { id: CREATIVE_SET_ID, version: 1, status: 'approved' },
            approvedPlan: {
              id: '01900000-0000-7000-8000-000000000004',
              version: 1,
              totalPoisha: 3000000,
            },
            publishedCampaign: null,
            queueStatus: 'waiting_for_meta',
            missing: ['meta_not_connected'],
          },
          {
            organisation: { id: ORG_ID, name: 'Shapla' },
            campaign: {
              id: '01900000-0000-7000-8000-000000000023',
              number: 3,
              name: 'Blocked',
              stage: 'creatives',
              startedAt,
            },
            meta: {
              status: 'not_connected',
              adAccountName: null,
              adAccountId: null,
              pageName: null,
            },
            creativeSet: { id: CREATIVE_SET_ID, version: 1, status: 'approved' },
            approvedPlan: null,
            publishedCampaign: null,
            queueStatus: 'blocked',
            missing: ['meta_not_connected', 'budget_plan_not_approved'],
          },
        ],
      });

      const staff = makeIdentity(STAFF_ID);
      const owner = makeIdentity(OWNER_ID);
      await expect(useCases.listPublishingQueue(owner)).rejects.toBeInstanceOf(ForbiddenError);

      const page1 = await useCases.listPublishingQueue(staff, { page: 1, limit: 2 });
      expect(page1.pagination.total).toBe(3);
      expect(page1.items.map((i) => i.queueStatus)).toEqual([
        'ready_to_publish',
        'waiting_for_meta',
      ]);
      expect(page1.items[1]?.missing).toEqual(['meta_not_connected']);

      const page2 = await useCases.listPublishingQueue(staff, { page: 2, limit: 2 });
      expect(page2.items[0]?.queueStatus).toBe('blocked');
      expect(page2.items[0]?.missing).toEqual(['meta_not_connected', 'budget_plan_not_approved']);
    });
  });
});
