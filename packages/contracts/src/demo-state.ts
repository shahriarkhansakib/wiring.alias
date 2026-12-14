import { z } from 'zod';
import { BriefSchema } from './brief.js';
import { BudgetPlanSchema } from './budget-plan.js';
import { CampaignSchema } from './campaign.js';
import { CampaignMetricsSchema } from './campaign-metrics.js';
import { ClientFactsSchema } from './client-facts.js';
import { ClientOrganisationSchema } from './client-organisation.js';
import { ConversationReadSchema, ConversationSchema } from './conversation.js';
import { CreativeSetSchema } from './creative-set.js';
import { EntityIdSchema, IsoDateTimeSchema } from './ids-and-times.js';
import { InsightSchema } from './insight.js';
import { KnowledgeFactSchema } from './knowledge-fact.js';
import { MessageSchema } from './message.js';
import { MetaConnectionSchema } from './meta-connection.js';
import { PersonaSchema } from './persona.js';
import { PostAnalyticsSchema } from './post-analytics.js';
import { PublishedPostSchema } from './published-post.js';
import { RunSchema } from './run.js';

/**
 * The version of the stored demo shape. Raise it when `DemoStateSchema` changes in a way old
 * saved states don't fit; the data layer then falls back to the fixtures instead of crashing.
 */
export const DEMO_STATE_SCHEMA_VERSION = 6;

/** Who is using the demo: the signed-in persona (or none) and the organisation they picked. */
export const DemoSessionSchema = z.object({
  personaId: EntityIdSchema.nullable().describe('The signed-in persona; null when signed out'),
  selectedOrganisationId: EntityIdSchema.nullable().describe(
    'The client organisation picked in the workspace switcher; null when none',
  ),
});
export type DemoSession = z.infer<typeof DemoSessionSchema>;

/**
 * The whole demo: every collection plus the session and the demo clock. This is what the data
 * layer keeps in memory and saves in the browser (the session per tab). It is demo-only and does
 * not move to the main app; the entity schemas do.
 */
export const DemoStateSchema = z.object({
  schemaVersion: z.literal(DEMO_STATE_SCHEMA_VERSION),
  clock: IsoDateTimeSchema.describe(
    'The demo’s "now". Actions stamp records with it and move it on, so replays are identical',
  ),
  session: DemoSessionSchema,
  personas: z.array(PersonaSchema),
  organisations: z.array(ClientOrganisationSchema),
  runs: z.array(RunSchema),
  conversations: z.array(ConversationSchema),
  messages: z.array(MessageSchema),
  briefs: z.array(BriefSchema),
  budgetPlans: z.array(BudgetPlanSchema),
  creativeSets: z.array(CreativeSetSchema),
  campaigns: z.array(CampaignSchema),
  campaignMetrics: z.array(CampaignMetricsSchema),
  insights: z.array(InsightSchema),
  knowledgeFacts: z.array(KnowledgeFactSchema),
  metaConnections: z.array(MetaConnectionSchema),
  publishedPosts: z.array(PublishedPostSchema),
  clientFacts: z.array(ClientFactsSchema),
  conversationReads: z.array(ConversationReadSchema),
  postAnalytics: z.array(PostAnalyticsSchema),
});
export type DemoState = z.infer<typeof DemoStateSchema>;
