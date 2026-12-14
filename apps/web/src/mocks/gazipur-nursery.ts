import type {
  Brief,
  BudgetPlan,
  ClientFacts,
  Conversation,
  CreativeSet,
  KnowledgeFact,
  Message,
  Run,
} from '@alias/contracts';
import { daysFromBase, minutesFromBase } from './demo-clock';
import { emptyClientFacts, ORG_GAZIPUR_NURSERY } from './organisations';

/**
 * Gazipur Green Nursery (Gazipur): assigned to Tanvir (D2), whatsapp conversation in
 * `staff_handling` held and already read by Tanvir, run 1 at `creatives` with Brief v1 and
 * BudgetPlan v1 approved and CreativeSet v1 in `staff_review`, Meta not connected.
 */
const RUN = 'run-gazipur-1';
const TANVIR = 'persona-tanvir';
const MAHMUD = 'persona-mahmud';

export const gazipurRun: Run = {
  id: RUN,
  organisationId: ORG_GAZIPUR_NURSERY,
  number: 1,
  stage: 'creatives',
  startedAt: daysFromBase(-9),
};

export const GAZIPUR_CONVERSATION = 'conversation-gazipur';

export const gazipurConversation: Conversation = {
  id: GAZIPUR_CONVERSATION,
  organisationId: ORG_GAZIPUR_NURSERY,
  runId: RUN,
  channel: 'whatsapp',
  state: 'staff_handling',
  assignedStaffId: TANVIR,
};

export const gazipurMessages: Message[] = [
  {
    id: 'message-gazipur-1',
    conversationId: GAZIPUR_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'Please review our monstera and ceramic planter creatives and let us know if Dhaka delivery rates look clear.',
    sentAt: minutesFromBase(-5 * 24 * 60 - 2),
    quickReplies: [],
  },
  {
    id: 'message-gazipur-2',
    conversationId: GAZIPUR_CONVERSATION,
    author: 'system',
    staffId: null,
    text: 'Tanvir Hasan took over the conversation',
    sentAt: minutesFromBase(-5 * 24 * 60 - 1),
    quickReplies: [],
  },
  {
    id: 'message-gazipur-3',
    conversationId: GAZIPUR_CONVERSATION,
    author: 'staff',
    staffId: TANVIR,
    text: 'On it, Mahmud — reviewing the four plant and planter creatives in Studio now.',
    sentAt: daysFromBase(-5),
    quickReplies: [],
  },
];

export const gazipurBrief: Brief = {
  id: 'brief-gazipur-1-v1',
  runId: RUN,
  version: 1,
  status: 'approved',
  approvals: [
    { by: TANVIR, side: 'staff', decision: 'approved', comment: null, at: daysFromBase(-8) },
    { by: MAHMUD, side: 'client', decision: 'approved', comment: null, at: daysFromBase(-7) },
  ],
  businessName: 'Gazipur Green Nursery',
  offer: 'Indoor monstera, snake plants, and kiln-glazed ceramic planters from Gazipur',
  goal: 'Generate WhatsApp orders for potted indoor plant sets delivered across Dhaka and Gazipur',
  audience: {
    areas: ['Dhaka', 'Gazipur', 'Uttara'],
    ageRange: { min: 24, max: 52 },
    interests: ['Indoor plants', 'Home decor', 'Balcony gardening'],
  },
  budget: 2_800_000,
  durationDays: 14,
  keyMessage: 'Hardened indoor foliage potted in kiln-glazed planters from our Gazipur greenhouse',
  tone: 'Calm and helpful',
};

export const gazipurPlan: BudgetPlan = {
  id: 'budget-plan-gazipur-1-v1',
  runId: RUN,
  version: 1,
  status: 'approved',
  approvals: [
    { by: TANVIR, side: 'staff', decision: 'approved', comment: null, at: daysFromBase(-6) },
    { by: MAHMUD, side: 'client', decision: 'approved', comment: null, at: daysFromBase(-5) },
  ],
  total: 2_800_000,
  durationDays: 14,
  allocations: [
    { placement: 'facebook_feed', amount: 1_400_000 },
    { placement: 'instagram_feed', amount: 800_000 },
    { placement: 'stories', amount: 600_000 },
  ],
  expectedResults: { messages: { low: 75, high: 120 } },
  researchSummary: {
    points: [
      'Apartment buyers ask whether plants survive low light and how soil packs in delivery.',
    ],
    competitorNotes: ['Weekend plant fairs advertise cuttings without ceramic pots included.'],
    assumptions: ['Own van delivery handles Dhaka metro and Gazipur orders within 48 hours.'],
  },
};

export const gazipurCreativeSet: CreativeSet = {
  id: 'creative-set-gazipur-1-v1',
  runId: RUN,
  version: 1,
  status: 'staff_review',
  approvals: [],
  creatives: [
    {
      id: 'creative-gazipur-1-feed-1',
      placement: 'feed',
      imageSrc: '/demo/gazipur-monstera-feed.svg',
      imageAlt:
        'Flat green illustration of a monstera leaf in a terracotta pot with the words "Monstera sets".',
      primaryText: 'Shade-grown indoor monstera delivered potted from our Gazipur greenhouse.',
      headline: 'Potted monstera from Gazipur',
      callToAction: 'send_message',
    },
    {
      id: 'creative-gazipur-1-feed-2',
      placement: 'feed',
      imageSrc: '/demo/gazipur-planters-feed.svg',
      imageAlt:
        'Flat illustration of three glazed ceramic planters with foliage and the words "Ceramic planters".',
      primaryText: 'Three glazed ceramic planters sized for study desks and apartment balconies.',
      headline: 'Glazed ceramic planter trio',
      callToAction: 'learn_more',
    },
    {
      id: 'creative-gazipur-1-story-1',
      placement: 'story',
      imageSrc: '/demo/gazipur-monstera-story.svg',
      imageAlt:
        'Tall vertical illustration of a broadleaf foliage plant in a cream pot reading "Indoor foliage".',
      primaryText: 'Bring low-maintenance greenery to your flat — delivered potted to your door.',
      headline: 'Low-light indoor foliage',
      callToAction: 'send_message',
    },
    {
      id: 'creative-gazipur-1-story-2',
      placement: 'story',
      imageSrc: '/demo/gazipur-shelf-story.svg',
      imageAlt:
        'Tall vertical illustration of potted desk plants on wooden shelves reading "Shelf plant trio".',
      primaryText: 'Compact trailing plants and snake plant pots curated for shelves.',
      headline: 'Shelf plant trio',
      callToAction: 'order_now',
    },
  ],
};

export const gazipurKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-gazipur-1',
    organisationId: ORG_GAZIPUR_NURSERY,
    statement:
      'Delivers potted indoor foliage by nursery van across Dhaka and Gazipur within 48 hours.',
    source: 'chat',
    learnedAt: daysFromBase(-8),
  },
  {
    id: 'knowledge-fact-gazipur-2',
    organisationId: ORG_GAZIPUR_NURSERY,
    statement:
      'Primary product focus is shade-acclimated monstera and glazed ceramic planter sets.',
    source: 'brief',
    learnedAt: daysFromBase(-7),
  },
];

export const gazipurClientFacts: ClientFacts = emptyClientFacts(ORG_GAZIPUR_NURSERY, {
  companyName: 'Gazipur Green Nursery',
  industry: 'Indoor foliage plants and ceramic planters',
  businessLocation: 'Gazipur',
  productName: 'Indoor monstera and glazed ceramic planters',
  category: 'Indoor Plants & Planters',
  retailPrice: '৳1,250 starting potted set',
  description: gazipurBrief.offer,
  primaryOffer: 'Complimentary care card and drainage tray with every planter set',
  primaryObjective: gazipurBrief.goal,
  desiredResult: '80 potted plant WhatsApp orders in 14 days',
  ageRange: '24–52',
  location: 'Dhaka, Gazipur, Uttara',
  totalBudget: gazipurBrief.budget,
  currency: 'BDT',
  targetDuration: `${gazipurBrief.durationDays} days`,
  brandVoice: gazipurBrief.tone,
  brandPositioning: gazipurBrief.keyMessage,
  brandColors: ['Forest Green', 'Terracotta'],
  preferredPlatforms: ['Facebook', 'Instagram'],
});
