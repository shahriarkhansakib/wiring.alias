import type {
  Brief,
  ClientFacts,
  Conversation,
  KnowledgeFact,
  Message,
  Run,
} from '@alias/contracts';
import { daysFromBase, minutesFromBase } from './demo-clock';
import { emptyClientFacts, ORG_BANANI_BOTANICALS } from './organisations';

/**
 * Banani Botanicals (Banani, Dhaka): assigned to Nusrat (D2), instagram conversation in
 * `ai_handling` already read by Nusrat, run 1 at `brief` with Brief v1 in `client_review`, Meta not
 * connected.
 */
const RUN = 'run-banani-1';
const NUSRAT = 'persona-nusrat';

export const bananiRun: Run = {
  id: RUN,
  organisationId: ORG_BANANI_BOTANICALS,
  number: 1,
  stage: 'brief',
  startedAt: daysFromBase(-5),
};

export const BANANI_CONVERSATION = 'conversation-banani';

export const bananiConversation: Conversation = {
  id: BANANI_CONVERSATION,
  organisationId: ORG_BANANI_BOTANICALS,
  runId: RUN,
  channel: 'instagram',
  state: 'ai_handling',
  assignedStaffId: null,
};

export const bananiMessages: Message[] = [
  {
    id: 'message-banani-1',
    conversationId: BANANI_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'We bottle cold-pressed botanical skincare and hair oils in Banani. Ready to review our brief v1 for a 14-day launch.',
    sentAt: minutesFromBase(-3 * 24 * 60 - 1),
    quickReplies: [],
  },
  {
    id: 'message-banani-2',
    conversationId: BANANI_CONVERSATION,
    author: 'ai',
    staffId: null,
    text: 'Your brief v1 has been approved by Nusrat Jahan and is waiting for your approval to start the budget plan.',
    sentAt: daysFromBase(-3),
    quickReplies: [],
  },
];

export const bananiBrief: Brief = {
  id: 'brief-banani-1-v1',
  runId: RUN,
  version: 1,
  status: 'client_review',
  approvals: [
    { by: NUSRAT, side: 'staff', decision: 'approved', comment: null, at: daysFromBase(-4) },
  ],
  businessName: 'Banani Botanicals',
  offer: 'Cold-pressed rosehip facial oil and neem-amla scalp serum sets in amber glass bottles',
  goal: 'Book Instagram DM consultations and starter serum orders from Dhaka skincare buyers',
  audience: {
    areas: ['Dhaka', 'Chattogram'],
    ageRange: { min: 22, max: 42 },
    interests: ['Clean skincare', 'Botanical beauty', 'Hair care'],
  },
  budget: 3_000_000,
  durationDays: 14,
  keyMessage: 'Small-batch cold-pressed botanicals blended in Banani without synthetic fragrance',
  tone: 'Calm and ingredient-led',
};

export const bananiKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-banani-1',
    organisationId: ORG_BANANI_BOTANICALS,
    statement:
      'All botanical oils are cold-pressed in Banani in small weekly batches without synthetic fragrance.',
    source: 'chat',
    learnedAt: daysFromBase(-3),
  },
];

export const bananiClientFacts: ClientFacts = emptyClientFacts(ORG_BANANI_BOTANICALS, {
  companyName: 'Banani Botanicals',
  industry: 'Cold-pressed botanical skincare and hair oils',
  businessLocation: 'Banani, Dhaka',
  productName: 'Cold-pressed botanical skincare and hair oils',
  category: 'Skincare & Hair Care',
  description: bananiBrief.offer,
  primaryOffer: 'Complimentary dropper travel mini on starter oil sets',
  primaryObjective: bananiBrief.goal,
  desiredResult: '65 Instagram DM consultations in 14 days',
  ageRange: '22–42',
  location: 'Dhaka, Chattogram',
  totalBudget: bananiBrief.budget,
  currency: 'BDT',
  targetDuration: `${bananiBrief.durationDays} days`,
  brandVoice: bananiBrief.tone,
  brandPositioning: bananiBrief.keyMessage,
  brandColors: ['Sage', 'Amber'],
  preferredPlatforms: ['Instagram', 'Facebook'],
});
