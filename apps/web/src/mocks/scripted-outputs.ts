import type {
  Brief,
  BudgetPlan,
  CampaignMetrics,
  ClientFacts,
  Creative,
  CreativePlacement,
  Insight,
  KnowledgeFact,
} from '@alias/contracts';
import { emptyClientFacts, ORG_KANCHAN_BAKE_HOUSE } from './organisations';

/**
 * What the simulated AI agents produce for the story of run 1 at Kanchan Bake House
 * (docs/screen-map.md, "The story of run 1"). The data layer adds ids, versions, statuses and
 * times; these are only the contents. The numbers are the story's, exactly.
 */

/** A brief's content: everything the AI writes, without the record's bookkeeping. */
export type BriefContent = Omit<
  Brief,
  'id' | 'runId' | 'version' | 'status' | 'approvals' | 'businessName'
>;

const audience = {
  areas: ['Dhanmondi', 'Mohammadpur', 'Lalmatia'],
  ageRange: { min: 22, max: 45 },
  interests: ['Birthday parties', 'Desserts and baking', 'Food delivery'],
};

/** Brief v1, written from the intake answers. */
export const briefV1: BriefContent = {
  offer: 'Custom cakes for birthdays and celebrations, from ৳1,500',
  goal: 'More orders through Facebook and Instagram messages',
  audience,
  budget: 3_000_000,
  durationDays: 14,
  keyMessage: 'Custom cakes, baked at home and delivered to your door',
  tone: 'Warm and friendly',
};

/** Client facts captured for Kanchan Bake House once intake completes, consistent with `briefV1`. */
export const kanchanBakeHouseFactsAfterIntake: ClientFacts = emptyClientFacts(
  ORG_KANCHAN_BAKE_HOUSE,
  {
    companyName: 'Kanchan Bake House',
    industry: 'Home bakery: custom cakes and cookie boxes',
    businessLocation: 'Dhanmondi, Dhaka',
    description: briefV1.offer,
    primaryObjective: briefV1.goal,
    ageRange: `${briefV1.audience.ageRange.min}–${briefV1.audience.ageRange.max}`,
    location: briefV1.audience.areas.join(', '),
    totalBudget: briefV1.budget,
    currency: 'BDT',
    targetDuration: `${briefV1.durationDays} days`,
    brandVoice: briefV1.tone,
    brandPositioning: briefV1.keyMessage,
    preferredPlatforms: ['Facebook', 'Instagram'],
  },
);

/**
 * Brief v2 after Farzana's change request ("Add cookie boxes for Eid gifts"). The scripted AI
 * always writes this version, whatever the comment says; the comment is stored and shown (D6).
 * Later change requests produce the same content again as v3, v4, …
 */
export const briefV2: BriefContent = {
  ...briefV1,
  offer: 'Custom cakes from ৳1,500, and cookie boxes for Eid gifts',
  audience: { ...audience, interests: [...audience.interests, 'Eid gifts'] },
  keyMessage: 'Custom cakes and Eid cookie boxes, baked at home and delivered to your door',
};

/** A budget plan's content, without the record's bookkeeping. */
export type PlanContent = Omit<BudgetPlan, 'id' | 'runId' | 'version' | 'status' | 'approvals'>;

/** The AG-4 planner's plan: ৳30,000 over 14 days, split 15,000 / 9,000 / 6,000. */
export const planContent: PlanContent = {
  total: 3_000_000,
  durationDays: 14,
  allocations: [
    { placement: 'facebook_feed', amount: 1_500_000 },
    { placement: 'instagram_feed', amount: 900_000 },
    { placement: 'stories', amount: 600_000 },
  ],
  expectedResults: { messages: { low: 150, high: 250 } },
  researchSummary: {
    points: [
      'Cake and dessert orders in Dhanmondi peak in the evening, between 7 and 10 pm.',
      'Ads that open a message conversation cost less per order than ads that send people to a website, for home bakeries.',
      'Gift boxes sell well in the weeks before Eid.',
    ],
    competitorNotes: [
      'Two nearby home bakeries offer free delivery on orders above ৳2,000.',
      'Most competitors show only photos of cakes, with no price.',
    ],
    assumptions: [
      'Delivery stays within Dhanmondi, Mohammadpur and Lalmatia.',
      'Orders are taken and confirmed by message, not on a website.',
    ],
  },
};

/** A creative's content; the data layer gives each one an id. */
export type CreativeContent = Omit<Creative, 'id'>;

/** The creative studio's four creatives: two Feed, two Story (Q4: local SVG illustrations). */
export const creativeContents: CreativeContent[] = [
  {
    placement: 'feed',
    imageSrc: '/demo/kanchan-custom-cake-feed.svg',
    imageAlt: 'Illustration of a two-tier pink birthday cake with the words "Custom cakes".',
    primaryText:
      'Birthdays deserve a cake made just for them. Tell us the theme and we bake it at home, fresh, from ৳1,500.',
    headline: 'Custom cakes, delivered in Dhanmondi',
    callToAction: 'send_message',
  },
  {
    placement: 'feed',
    imageSrc: '/demo/kanchan-cookie-box-feed.svg',
    imageAlt: 'Illustration of an open gift box of round cookies with the words "Eid cookie box".',
    primaryText:
      'Send something sweet this Eid. Our cookie boxes are baked fresh and delivered gift-wrapped.',
    headline: 'Eid cookie boxes for family and friends',
    callToAction: 'order_now',
  },
  {
    placement: 'story',
    imageSrc: '/demo/kanchan-custom-cake-story.svg',
    imageAlt: 'Tall illustration of a birthday cake with candles and the words "Custom cakes".',
    primaryText: 'Your theme, our oven. Message us to order your custom cake.',
    headline: 'Order your custom cake',
    callToAction: 'send_message',
  },
  {
    placement: 'story',
    imageSrc: '/demo/kanchan-cookie-box-story.svg',
    imageAlt: 'Tall illustration of a stack of cookie gift boxes with the words "Eid cookie box".',
    primaryText:
      'Eid gifts, sorted. Fresh cookie boxes delivered in Dhanmondi, Mohammadpur and Lalmatia.',
    headline: 'Eid cookie boxes',
    callToAction: 'send_message',
  },
];

/**
 * Deterministic alternate creative variants per placement, cycled through when staff regenerate
 * a single creative in `/admin/studio`.
 */
export const creativeVariants: Record<CreativePlacement, CreativeContent[]> = {
  feed: [
    ...creativeContents.filter((creative) => creative.placement === 'feed'),
    {
      placement: 'feed',
      imageSrc: '/demo/kanchan-custom-cake-feed.svg',
      imageAlt: 'Illustration of a two-tier pink birthday cake with the words "Custom cakes".',
      primaryText:
        'Same-week custom birthday cakes from our home kitchen. Pick your flavours and message us to book.',
      headline: 'Book your custom cake today',
      callToAction: 'order_now',
    },
  ],
  story: [
    ...creativeContents.filter((creative) => creative.placement === 'story'),
    {
      placement: 'story',
      imageSrc: '/demo/kanchan-cookie-box-story.svg',
      imageAlt:
        'Tall illustration of a stack of cookie gift boxes with the words "Eid cookie box".',
      primaryText:
        'Freshly baked Eid cookie gift boxes, ready for evening delivery across Dhanmondi.',
      headline: 'Order Eid gift boxes',
      callToAction: 'order_now',
    },
  ],
};

/** The campaign's name on Meta. */
export const campaignName = 'Kanchan Bake House: custom cakes and Eid cookie boxes';

/** What Meta reports after 14 days (the story's numbers: CTR 2.04%, CPC ৳7.65). */
export const metricsContent: Pick<
  CampaignMetrics,
  'spend' | 'impressions' | 'clicks' | 'messages'
> = {
  spend: 2_845_000,
  impressions: 182_400,
  clicks: 3_720,
  messages: 214,
};

/** How long the campaign runs before its results are recorded. */
export const CAMPAIGN_DAYS = 14;

/** The insights agent's analysis. `summary` is client-visible; the rest is staff-only (D14). */
export const insightContent: Pick<Insight, 'summary' | 'findings' | 'recommendations'> = {
  summary:
    'Your ads started 214 message conversations for ৳28,450. Stories brought messages at the lowest cost, and most people wrote to you between 7 and 10 pm.',
  findings: [
    'Stories brought message conversations at the lowest cost of the three placements.',
    'Most orders came between 7 and 10 pm.',
    'Cookie box ads got more clicks in the second week, closer to Eid.',
  ],
  recommendations: [
    'For the next run: Stories ৳12,000, Facebook Feed ৳11,000, Instagram Feed ৳7,000.',
    'Show ads in the evening only.',
  ],
};

/** A knowledge fact's content; the data layer adds the id, organisation and time. */
export type KnowledgeContent = Pick<KnowledgeFact, 'statement' | 'source'>;

/** Facts Alias learns along the story, at the step that teaches them. */
export const knowledgeAfterIntake: KnowledgeContent[] = [
  { statement: 'Delivers in Dhanmondi, Mohammadpur and Lalmatia.', source: 'chat' },
];
export const knowledgeAfterBriefApproved: KnowledgeContent[] = [
  { statement: 'Custom cakes start at ৳1,500 (the minimum order).', source: 'brief' },
];
export const knowledgeAfterResults: KnowledgeContent[] = [
  { statement: 'Best sellers: custom birthday cakes and Eid cookie boxes.', source: 'campaign' },
  { statement: 'Most customers order between 7 and 10 pm.', source: 'campaign' },
];
