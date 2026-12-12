import type {
  ApprovalRecord,
  Brief,
  BudgetPlan,
  Campaign,
  CampaignMetrics,
  ClientFacts,
  Conversation,
  CreativeSet,
  Insight,
  KnowledgeFact,
  Message,
  MetaConnection,
  Run,
} from '@alias/contracts';
import { daysFromBase } from './demo-clock';
import { emptyClientFacts, fakeAdAccounts, ORG_SHAPLA_WEAVES } from './organisations';

/**
 * Shapla Weaves (Sylhet): run 1 finished, with a live campaign, its metrics and insights, and Meta
 * connected. No operator is assigned, so only the admin sees it (D2). Rashed Karim is the owner;
 * the admin, Nusrat Jahan, approved on the staff side.
 */
const RUN = 'run-shapla-1';
const NUSRAT = 'persona-nusrat';
const RASHED = 'persona-rashed';

/** Staff approve, then the client, a day apart. */
function approvedBy(day: number): ApprovalRecord[] {
  return [
    { by: NUSRAT, side: 'staff', decision: 'approved', comment: null, at: daysFromBase(day) },
    { by: RASHED, side: 'client', decision: 'approved', comment: null, at: daysFromBase(day + 1) },
  ];
}

export const shaplaRun: Run = {
  id: RUN,
  organisationId: ORG_SHAPLA_WEAVES,
  number: 1,
  stage: 'results',
  startedAt: daysFromBase(-40),
};

export const SHAPLA_CONVERSATION = 'conversation-shapla';

export const shaplaConversation: Conversation = {
  id: SHAPLA_CONVERSATION,
  organisationId: ORG_SHAPLA_WEAVES,
  runId: RUN,
  channel: 'messenger',
  state: 'ai_handling',
  assignedStaffId: null,
};

export const shaplaMessages: Message[] = [
  {
    id: 'message-shapla-1',
    conversationId: SHAPLA_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'Hello! We weave handloom cotton sarees and scarves in Sylhet and want more message orders from Dhaka.',
    sentAt: daysFromBase(-40),
    quickReplies: [],
  },
  {
    id: 'message-shapla-2',
    conversationId: SHAPLA_CONVERSATION,
    author: 'ai',
    staffId: null,
    text: 'Welcome to Alias! Your campaign brief and results for Shapla Weaves are all set.',
    sentAt: daysFromBase(-40),
    quickReplies: [],
  },
];

export const shaplaBrief: Brief = {
  id: 'brief-shapla-1-v1',
  runId: RUN,
  version: 1,
  status: 'approved',
  approvals: approvedBy(-39),
  businessName: 'Shapla Weaves',
  offer: 'Handloom cotton sarees and scarves, woven in Sylhet',
  goal: 'More orders through Facebook and Instagram messages from Dhaka and Sylhet',
  audience: {
    areas: ['Sylhet', 'Dhaka'],
    ageRange: { min: 25, max: 55 },
    interests: ['Handloom', 'Traditional clothing', 'Weddings'],
  },
  budget: 4_000_000,
  durationDays: 21,
  keyMessage: 'Sarees woven by hand, sent from Sylhet to your door',
  tone: 'Calm and proud of the craft',
};

export const shaplaPlan: BudgetPlan = {
  id: 'budget-plan-shapla-1-v1',
  runId: RUN,
  version: 1,
  status: 'approved',
  approvals: approvedBy(-37),
  total: 4_000_000,
  durationDays: 21,
  allocations: [
    { placement: 'facebook_feed', amount: 2_000_000 },
    { placement: 'instagram_feed', amount: 1_200_000 },
    { placement: 'stories', amount: 800_000 },
  ],
  expectedResults: { messages: { low: 120, high: 200 } },
  researchSummary: {
    points: ['Saree buyers compare several shops before writing; clear prices help.'],
    competitorNotes: ['Large Dhaka shops advertise discounts; few show the weaving itself.'],
    assumptions: ['Orders ship by courier from Sylhet within three days.'],
  },
};

export const shaplaCreativeSet: CreativeSet = {
  id: 'creative-set-shapla-1-v1',
  runId: RUN,
  version: 1,
  status: 'approved',
  approvals: approvedBy(-35),
  creatives: [
    {
      id: 'creative-shapla-1-feed',
      placement: 'feed',
      imageSrc: '/demo/shapla-saree-feed.svg',
      imageAlt:
        'Illustration of a folded green and red handloom saree with the words "Handloom sarees".',
      primaryText: 'Every saree is woven by hand in Sylhet. Message us to see this week’s colours.',
      headline: 'Handloom sarees from Sylhet',
      callToAction: 'send_message',
    },
    {
      id: 'creative-shapla-1-story',
      placement: 'story',
      imageSrc: '/demo/shapla-scarf-story.svg',
      imageAlt: 'Tall illustration of a striped handloom scarf with the words "Handwoven scarves".',
      primaryText: 'Light cotton scarves for every day, woven on our looms.',
      headline: 'Handwoven scarves',
      callToAction: 'learn_more',
    },
  ],
};

export const shaplaCampaign: Campaign = {
  id: 'campaign-shapla-1',
  runId: RUN,
  organisationId: ORG_SHAPLA_WEAVES,
  name: 'Shapla Weaves: handloom sarees and scarves',
  status: 'live',
  publishedAt: daysFromBase(-32),
  budget: 4_000_000,
  creativeSetId: 'creative-set-shapla-1-v1',
};

export const shaplaMetrics: CampaignMetrics = {
  campaignId: 'campaign-shapla-1',
  from: daysFromBase(-32),
  to: daysFromBase(-11),
  spend: 3_812_500,
  impressions: 241_300,
  clicks: 4_105,
  messages: 167,
};

export const shaplaInsight: Insight = {
  id: 'insight-shapla-1',
  campaignId: 'campaign-shapla-1',
  summary:
    'Your ads started 167 message conversations for ৳38,125. Most came from Dhaka, and the saree Feed post did best.',
  findings: [
    'Dhaka brought twice as many conversations as Sylhet.',
    'The saree Feed post had the lowest cost per conversation.',
  ],
  recommendations: [
    'For the next run: put more of the budget on Dhaka and on Facebook Feed.',
    'Show prices in the ad text.',
  ],
  createdAt: daysFromBase(-10),
};

export const shaplaKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-shapla-1',
    organisationId: ORG_SHAPLA_WEAVES,
    statement: 'Ships by courier from Sylhet within three days.',
    source: 'chat',
    learnedAt: daysFromBase(-40),
  },
  {
    id: 'knowledge-fact-shapla-2',
    organisationId: ORG_SHAPLA_WEAVES,
    statement: 'Most buyers are in Dhaka.',
    source: 'campaign',
    learnedAt: daysFromBase(-10),
  },
];

const shaplaAccount = fakeAdAccounts[ORG_SHAPLA_WEAVES];
if (!shaplaAccount) throw new Error('Shapla Weaves needs a fake ad account');

export const shaplaMetaConnection: MetaConnection = {
  organisationId: ORG_SHAPLA_WEAVES,
  status: 'connected',
  ...shaplaAccount,
  connectedAt: daysFromBase(-34),
  connectedBy: RASHED,
};

export const shaplaClientFacts: ClientFacts = emptyClientFacts(ORG_SHAPLA_WEAVES, {
  companyName: 'Shapla Weaves',
  industry: 'Handloom sarees and scarves',
  businessLocation: 'Sylhet',
  productName: 'Handloom cotton sarees and scarves',
  category: 'Handloom apparel',
  description: shaplaBrief.offer,
  primaryOffer: 'Complimentary wooden gift box on orders over ৳3,500',
  primaryObjective: shaplaBrief.goal,
  ageRange: `${shaplaBrief.audience.ageRange.min}–${shaplaBrief.audience.ageRange.max}`,
  location: shaplaBrief.audience.areas.join(', '),
  totalBudget: shaplaBrief.budget,
  currency: 'BDT',
  targetDuration: `${shaplaBrief.durationDays} days`,
  brandVoice: shaplaBrief.tone,
  brandPositioning: shaplaBrief.keyMessage,
  brandColors: ['Crimson', 'Ivory'],
  preferredPlatforms: ['Facebook', 'Instagram'],
});
