import type {
  Brief,
  BudgetPlan,
  ClientFacts,
  Conversation,
  KnowledgeFact,
  Message,
  Run,
} from '@alias/contracts';
import { daysFromBase, minutesFromBase } from './demo-clock';
import { emptyClientFacts, ORG_UTTARA_FITWEAR } from './organisations';

/**
 * Uttara Fitwear (Uttara, Dhaka): unassigned (D2, visible to admin only), instagram conversation
 * waiting for staff, run 1 at `plan` stage with Brief v1 approved and BudgetPlan v1 in
 * `staff_review`, Meta not connected.
 */
const RUN = 'run-uttara-1';
const NUSRAT = 'persona-nusrat';
const FAHIM = 'persona-fahim';

export const uttaraRun: Run = {
  id: RUN,
  organisationId: ORG_UTTARA_FITWEAR,
  number: 1,
  stage: 'plan',
  startedAt: daysFromBase(-7),
};

export const UTTARA_CONVERSATION = 'conversation-uttara';

export const uttaraConversation: Conversation = {
  id: UTTARA_CONVERSATION,
  organisationId: ORG_UTTARA_FITWEAR,
  runId: RUN,
  channel: 'instagram',
  state: 'waiting_for_staff',
  assignedStaffId: null,
};

export const uttaraMessages: Message[] = [
  {
    id: 'message-uttara-1',
    conversationId: UTTARA_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'Can you confirm our placement split for cotton activewear and joggers before we approve the budget plan?',
    sentAt: minutesFromBase(-4 * 24 * 60 - 2),
    quickReplies: [],
  },
  {
    id: 'message-uttara-2',
    conversationId: UTTARA_CONVERSATION,
    author: 'ai',
    staffId: null,
    text: 'I have drafted budget plan v1 for ৳45,000 over 21 days and flagged your placement question for the Alias team.',
    sentAt: minutesFromBase(-4 * 24 * 60 - 1),
    quickReplies: [],
  },
  {
    id: 'message-uttara-3',
    conversationId: UTTARA_CONVERSATION,
    author: 'system',
    staffId: null,
    text: 'Waiting for an Alias team member',
    sentAt: daysFromBase(-4),
    quickReplies: [],
  },
];

export const uttaraBrief: Brief = {
  id: 'brief-uttara-1-v1',
  runId: RUN,
  version: 1,
  status: 'approved',
  approvals: [
    { by: NUSRAT, side: 'staff', decision: 'approved', comment: null, at: daysFromBase(-6) },
    { by: FAHIM, side: 'client', decision: 'approved', comment: null, at: daysFromBase(-5) },
  ],
  businessName: 'Uttara Fitwear',
  offer: 'Breathable combed-cotton training tees and tapered loungewear joggers',
  goal: 'Drive Instagram and Facebook message orders for two-piece activewear sets',
  audience: {
    areas: ['Dhaka', 'Gazipur', 'Narayanganj'],
    ageRange: { min: 20, max: 38 },
    interests: ['Running', 'Gym fitness', 'Athleisure'],
  },
  budget: 4_500_000,
  durationDays: 21,
  keyMessage: 'All-day breathable combed cotton tailored for Dhaka heat and workouts',
  tone: 'Energetic and practical',
};

export const uttaraPlan: BudgetPlan = {
  id: 'budget-plan-uttara-1-v1',
  runId: RUN,
  version: 1,
  status: 'staff_review',
  approvals: [],
  total: 4_500_000,
  durationDays: 21,
  allocations: [
    { placement: 'facebook_feed', amount: 2_000_000 },
    { placement: 'instagram_feed', amount: 1_500_000 },
    { placement: 'stories', amount: 1_000_000 },
  ],
  expectedResults: { messages: { low: 110, high: 175 } },
  researchSummary: {
    points: ['Activewear buyers ask about fabric weight (GSM) and size exchange before ordering.'],
    competitorNotes: [
      'Most local sports pages show gym clips without price or cotton spec details.',
    ],
    assumptions: ['Two-piece bundle pricing stays at ৳1,850 across Dhaka delivery zones.'],
  },
};

export const uttaraKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-uttara-1',
    organisationId: ORG_UTTARA_FITWEAR,
    statement:
      'Tees use 180 GSM combed ring-spun cotton stitched in Uttara with size exchanges within 5 days.',
    source: 'chat',
    learnedAt: daysFromBase(-6),
  },
  {
    id: 'knowledge-fact-uttara-2',
    organisationId: ORG_UTTARA_FITWEAR,
    statement:
      'Core focus is two-piece cotton activewear sets for Dhaka commuters and gym members aged 20–38.',
    source: 'brief',
    learnedAt: daysFromBase(-5),
  },
];

export const uttaraClientFacts: ClientFacts = emptyClientFacts(ORG_UTTARA_FITWEAR, {
  companyName: 'Uttara Fitwear',
  industry: 'Breathable cotton activewear and loungewear',
  businessLocation: 'Uttara, Dhaka',
  productName: 'Breathable combed-cotton training tees and joggers',
  category: 'Activewear & Apparel',
  retailPrice: '৳1,850 per two-piece set',
  description: uttaraBrief.offer,
  primaryOffer: '10% off two-piece training tee and jogger bundles',
  primaryObjective: uttaraBrief.goal,
  desiredResult: '120 activewear bundle orders in 21 days',
  ageRange: '20–38',
  location: 'Dhaka, Gazipur, Narayanganj',
  totalBudget: uttaraBrief.budget,
  currency: 'BDT',
  targetDuration: `${uttaraBrief.durationDays} days`,
  brandVoice: uttaraBrief.tone,
  brandPositioning: uttaraBrief.keyMessage,
  brandColors: ['Charcoal', 'Mint'],
  preferredPlatforms: ['Instagram', 'Facebook'],
});
