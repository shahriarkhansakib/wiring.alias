import { DEMO_STATE_SCHEMA_VERSION, type DemoState } from '@alias/contracts';
import { BASE_TIME, daysFromBase } from './demo-clock';
import { kanchanCateringConversation, kanchanCateringMessages } from './kanchan-catering';
import {
  KARNAFULI_CONVERSATION,
  karnafuliBriefs,
  karnafuliClientFacts,
  karnafuliConversation,
  karnafuliKnowledgeFacts,
  karnafuliMessages,
  karnafuliRun,
} from './karnafuli-leather';
import {
  emptyClientFacts,
  notConnected,
  ORG_KANCHAN_BAKE_HOUSE,
  ORG_KANCHAN_CATERING,
  ORG_KARNAFULI_LEATHER,
  ORG_PADMA_POTTERY,
  ORG_SREEMANGAL_LEAF,
  organisations,
} from './organisations';
import {
  padmaClientFacts,
  padmaConversation,
  padmaKnowledgeFacts,
  padmaMessages,
} from './padma-pottery';
import { PERSONA_NUSRAT, personas } from './personas';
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
import {
  sreemangalBrief,
  sreemangalClientFacts,
  sreemangalConversation,
  sreemangalKnowledgeFacts,
  sreemangalMessages,
  sreemangalRun,
} from './sreemangal-leaf';

/**
 * The `start` checkpoint: what the demo looks like before the story begins (docs/screen-map.md,
 * "Demo personas and data story").
 *
 * - Kanchan Bake House: exists (Farzana belongs to it), no conversation, no run, Meta not connected.
 * - Kanchan Catering: one conversation waiting for staff, no run, Meta not connected.
 * - Shapla Weaves: run 1 finished, campaign live with metrics and insights, Meta connected.
 * - Padma Pottery House (#1): website intake in `ai_handling`, no run, unassigned, Meta not connected.
 * - Sreemangal Leaf Co. (#2): website `waiting_for_staff`, assigned to Tanvir, Brief v1 `staff_review`.
 * - Karnafuli Leatherworks (#3): website `staff_handling` held/read by Nusrat, Brief v1 `changes_requested` + v2 `staff_review`.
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
    runs: [shaplaRun, sreemangalRun, karnafuliRun],
    conversations: [
      kanchanCateringConversation,
      shaplaConversation,
      padmaConversation,
      sreemangalConversation,
      karnafuliConversation,
    ],
    messages: [
      ...kanchanCateringMessages,
      ...shaplaMessages,
      ...padmaMessages,
      ...sreemangalMessages,
      ...karnafuliMessages,
    ],
    briefs: [shaplaBrief, sreemangalBrief, ...karnafuliBriefs],
    budgetPlans: [shaplaPlan],
    creativeSets: [shaplaCreativeSet],
    campaigns: [shaplaCampaign],
    campaignMetrics: [shaplaMetrics],
    insights: [shaplaInsight],
    knowledgeFacts: [
      ...shaplaKnowledgeFacts,
      ...padmaKnowledgeFacts,
      ...sreemangalKnowledgeFacts,
      ...karnafuliKnowledgeFacts,
    ],
    metaConnections: [
      notConnected(ORG_KANCHAN_BAKE_HOUSE),
      notConnected(ORG_KANCHAN_CATERING),
      shaplaMetaConnection,
      notConnected(ORG_PADMA_POTTERY),
      notConnected(ORG_SREEMANGAL_LEAF),
      notConnected(ORG_KARNAFULI_LEATHER),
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
      padmaClientFacts,
      sreemangalClientFacts,
      karnafuliClientFacts,
    ],
    conversationReads: [
      {
        conversationId: KARNAFULI_CONVERSATION,
        staffId: PERSONA_NUSRAT,
        lastReadAt: daysFromBase(-2),
      },
    ],
  } satisfies DemoState);
}
