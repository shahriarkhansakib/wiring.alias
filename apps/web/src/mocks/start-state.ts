import { DEMO_STATE_SCHEMA_VERSION, type DemoState } from '@alias/contracts';
import { BASE_TIME } from './demo-clock';
import { kanchanCateringConversation, kanchanCateringMessages } from './kanchan-catering';
import {
  emptyClientFacts,
  notConnected,
  ORG_KANCHAN_BAKE_HOUSE,
  ORG_KANCHAN_CATERING,
  organisations,
} from './organisations';
import { personas } from './personas';
import {
  shaplaBrief,
  shaplaCampaign,
  shaplaClientFacts,
  shaplaConversation,
  shaplaCreativeSet,
  shaplaInsight,
  shaplaKnowledgeFacts,
  shaplaMessages,
  shaplaMetaConnection,
  shaplaMetrics,
  shaplaPlan,
  shaplaRun,
} from './shapla-weaves';

/**
 * The `start` checkpoint: what the demo looks like before the story begins (docs/screen-map.md,
 * "Demo personas and data story").
 *
 * - Kanchan Bake House: exists (Farzana belongs to it), no conversation, no run, Meta not connected.
 * - Kanchan Catering: one conversation waiting for staff, no run, Meta not connected.
 * - Shapla Weaves: run 1 finished, campaign live with metrics and insights, Meta connected.
 *
 * Nobody is signed in. A function, so every caller gets its own copy to change.
 */
export function createStartState(): DemoState {
  return structuredClone({
    schemaVersion: DEMO_STATE_SCHEMA_VERSION,
    clock: BASE_TIME,
    session: { personaId: null, selectedOrganisationId: null },
    personas,
    organisations,
    runs: [shaplaRun],
    conversations: [kanchanCateringConversation, shaplaConversation],
    messages: [...kanchanCateringMessages, ...shaplaMessages],
    briefs: [shaplaBrief],
    budgetPlans: [shaplaPlan],
    creativeSets: [shaplaCreativeSet],
    campaigns: [shaplaCampaign],
    campaignMetrics: [shaplaMetrics],
    insights: [shaplaInsight],
    knowledgeFacts: shaplaKnowledgeFacts,
    metaConnections: [
      notConnected(ORG_KANCHAN_BAKE_HOUSE),
      notConnected(ORG_KANCHAN_CATERING),
      shaplaMetaConnection,
    ],
    publishedPosts: [
      {
        id: 'post-shapla-1',
        campaignId: shaplaCampaign.id,
        organisationId: shaplaCampaign.organisationId,
        platform: 'facebook',
        content: 'Handcrafted jamdani & terracotta collection — now open for pre-order.',
        status: 'published',
        publishedAt: shaplaCampaign.publishedAt,
      },
    ],
    postAnalytics: [
      {
        postId: 'post-shapla-1',
        organisationId: shaplaCampaign.organisationId,
        platform: 'facebook',
        impressions: 1500,
        reach: 1200,
        likes: 80,
        comments: 12,
        shares: 9,
        clicks: 23,
        engagementRate: 10.33,
        timeline: [
          {
            date: '2026-04-01',
            impressions: 900,
            reach: 740,
            likes: 48,
            comments: 7,
            shares: 5,
            clicks: 14,
            engagementRate: 10,
          },
          {
            date: '2026-04-02',
            impressions: 1500,
            reach: 1200,
            likes: 80,
            comments: 12,
            shares: 9,
            clicks: 23,
            engagementRate: 10.33,
          },
        ],
      },
    ],
    clientFacts: [
      emptyClientFacts(ORG_KANCHAN_BAKE_HOUSE, {
        companyName: 'Kanchan Bake House',
        businessLocation: 'Dhanmondi, Dhaka',
      }),
      emptyClientFacts(ORG_KANCHAN_CATERING, {
        companyName: 'Kanchan Catering',
        businessLocation: 'Dhaka',
      }),
      shaplaClientFacts,
    ],
    conversationReads: [],
  } satisfies DemoState);
}
