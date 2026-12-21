import { describe, expect, it } from 'vitest';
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
  CampaignInsightRecord,
  CampaignMetricsSnapshotRecord,
  MetaConnectionRecord,
  PostAnalyticsRecord,
  PublishedCampaignRecord,
  PublishedPostRecord,
} from '../domain/types.js';
import { calculateEngagementRate } from '../domain/types.js';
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

function createHarness(options?: { creativeStatus?: string | null }) {
  let meta: MetaConnectionRecord | null = null;
  const campaigns: PublishedCampaignRecord[] = [];
  const posts: PublishedPostRecord[] = [];
  const metrics: CampaignMetricsSnapshotRecord[] = [];
  const analytics: PostAnalyticsRecord[] = [];
  const insights: CampaignInsightRecord[] = [];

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
    async createCampaignInsight(input) {
      const now = new Date();
      const row = { ...input, createdAt: now, updatedAt: now };
      insights.push(row);
      return row;
    },
    async listInsightsByCampaign(orgId, campaignId) {
      return insights.filter((i) => i.organisationId === orgId && i.campaignId === campaignId);
    },
    async findInsightById(orgId, campaignId, insightId) {
      return (
        insights.find(
          (i) => i.organisationId === orgId && i.campaignId === campaignId && i.id === insightId,
        ) ?? null
      );
    },
  };

  const useCases = createPublishingUseCases({
    unitOfWork,
    authorizationEngine,
    publishingRepository: repo,
    findCampaignInOrganisation: async (_scope, campaignId) =>
      campaignId === CAMPAIGN_ID ? { id: campaignId } : null,
    findCreativeSetStatus: async () =>
      options?.creativeStatus === undefined ? 'approved' : options.creativeStatus,
  });

  return { useCases, analytics };
}

describe('publishing use cases', () => {
  describe('happy paths', () => {
    it('allows owner to connect Meta, staff to publish, and redacts insights for clients (D14)', async () => {
      const { useCases } = createHarness({ creativeStatus: 'approved' });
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
        budgetPoisha: 500000,
      });
      expect(published.status).toBe('live');

      await useCases.recordCampaignResults(staff, ORG_ID, CAMPAIGN_ID, {
        periodFrom: '2026-04-01T00:00:00.000Z',
        periodTo: '2026-04-14T00:00:00.000Z',
        spendPoisha: 400000,
        impressions: 1000,
        clicks: 50,
        messages: 10,
      });

      const staffInsights = await useCases.listCampaignInsights(staff, ORG_ID, CAMPAIGN_ID);
      expect(staffInsights[0]).toHaveProperty('findings');
      expect(staffInsights[0]).toHaveProperty('recommendations');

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

    it('gates publishing on connected Meta and approved creative set (409)', async () => {
      const { useCases } = createHarness({ creativeStatus: 'client_review' });
      const staff = makeIdentity(STAFF_ID);
      const owner = makeIdentity(OWNER_ID);

      await expect(
        useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'Blocked',
          budgetPoisha: 1000,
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
          budgetPoisha: 1000,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('refuses double publish and double results with 409', async () => {
      const { useCases } = createHarness({ creativeStatus: 'approved' });
      const staff = makeIdentity(STAFF_ID);
      const owner = makeIdentity(OWNER_ID);

      await useCases.connectMeta(owner, ORG_ID, {
        adAccountName: 'Shapla',
        adAccountId: 'act_1',
        pageName: 'Shapla Page',
      });
      await useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
        creativeSetId: CREATIVE_SET_ID,
        name: 'Launch',
        budgetPoisha: 1000,
      });

      await expect(
        useCases.publishCampaign(staff, ORG_ID, CAMPAIGN_ID, {
          creativeSetId: CREATIVE_SET_ID,
          name: 'Launch again',
          budgetPoisha: 1000,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      const resultsInput = {
        periodFrom: '2026-04-01T00:00:00.000Z',
        periodTo: '2026-04-14T00:00:00.000Z',
        spendPoisha: 500,
        impressions: 100,
        clicks: 5,
        messages: 1,
      };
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
});
