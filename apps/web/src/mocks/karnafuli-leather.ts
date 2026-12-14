import type {
  Brief,
  ClientFacts,
  Conversation,
  KnowledgeFact,
  Message,
  Run,
} from '@alias/contracts';
import { daysFromBase, minutesFromBase } from './demo-clock';
import { emptyClientFacts, ORG_KARNAFULI_LEATHER } from './organisations';

/**
 * Karnafuli Leatherworks (Chattogram): assigned to Nusrat (D2), website conversation in
 * `staff_handling` held and already read by Nusrat, run 1 at `brief` with Brief v1
 * `changes_requested` + Brief v2 `staff_review` (D6/D8), Meta not connected.
 */
const RUN = 'run-karnafuli-1';
const NUSRAT = 'persona-nusrat';
const NADIA = 'persona-nadia';

export const karnafuliRun: Run = {
  id: RUN,
  organisationId: ORG_KARNAFULI_LEATHER,
  number: 1,
  stage: 'brief',
  startedAt: daysFromBase(-4),
};

export const KARNAFULI_CONVERSATION = 'conversation-karnafuli';

export const karnafuliConversation: Conversation = {
  id: KARNAFULI_CONVERSATION,
  organisationId: ORG_KARNAFULI_LEATHER,
  runId: RUN,
  channel: 'website',
  state: 'staff_handling',
  assignedStaffId: NUSRAT,
};

export const karnafuliMessages: Message[] = [
  {
    id: 'message-karnafuli-1',
    conversationId: KARNAFULI_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'We hand-stitch leather messenger bags and wallets in Chattogram. Please include our lifetime stitch warranty and studio pickup option.',
    sentAt: minutesFromBase(-2 * 24 * 60 - 2),
    quickReplies: [],
  },
  {
    id: 'message-karnafuli-2',
    conversationId: KARNAFULI_CONVERSATION,
    author: 'system',
    staffId: null,
    text: 'Nusrat Jahan took over the conversation',
    sentAt: minutesFromBase(-2 * 24 * 60 - 1),
    quickReplies: [],
  },
  {
    id: 'message-karnafuli-3',
    conversationId: KARNAFULI_CONVERSATION,
    author: 'staff',
    staffId: NUSRAT,
    text: 'Thanks Nadia — I have updated brief v2 with your stitch warranty and Chattogram studio pickup for review.',
    sentAt: daysFromBase(-2),
    quickReplies: [],
  },
];

export const karnafuliBriefs: Brief[] = [
  {
    id: 'brief-karnafuli-1-v1',
    runId: RUN,
    version: 1,
    status: 'changes_requested',
    approvals: [
      { by: NUSRAT, side: 'staff', decision: 'approved', comment: null, at: daysFromBase(-3) },
      {
        by: NADIA,
        side: 'client',
        decision: 'changes_requested',
        comment: 'Please highlight our lifetime stitch warranty and add Chattogram pickup.',
        at: daysFromBase(-2),
      },
    ],
    businessName: 'Karnafuli Leatherworks',
    offer: 'Full-grain stitched leather messenger bags and bifold wallets',
    goal: 'Generate high-intent message inquiries from working professionals',
    audience: {
      areas: ['Chattogram', 'Dhaka'],
      ageRange: { min: 25, max: 50 },
      interests: ['Leather goods', 'Office accessories', 'Executive gifts'],
    },
    budget: 3_500_000,
    durationDays: 21,
    keyMessage: 'Hand-stitched in Chattogram to age gracefully for years',
    tone: 'Confident and understated',
  },
  {
    id: 'brief-karnafuli-1-v2',
    runId: RUN,
    version: 2,
    status: 'staff_review',
    approvals: [],
    businessName: 'Karnafuli Leatherworks',
    offer:
      'Full-grain stitched leather messenger bags and bifold wallets with a lifetime stitch warranty (courier or Chattogram studio pickup)',
    goal: 'Generate high-intent message inquiries from working professionals in Dhaka and Chattogram',
    audience: {
      areas: ['Chattogram', 'Dhaka'],
      ageRange: { min: 25, max: 50 },
      interests: ['Leather goods', 'Office accessories', 'Executive gifts'],
    },
    budget: 3_500_000,
    durationDays: 21,
    keyMessage: 'Hand-stitched in Chattogram with a lifetime stitch warranty',
    tone: 'Confident and understated',
  },
];

export const karnafuliKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-karnafuli-1',
    organisationId: ORG_KARNAFULI_LEATHER,
    statement: 'Offers a lifetime stitch warranty and studio pickup in Chattogram.',
    source: 'chat',
    learnedAt: daysFromBase(-2),
  },
];

export const karnafuliClientFacts: ClientFacts = emptyClientFacts(ORG_KARNAFULI_LEATHER, {
  companyName: 'Karnafuli Leatherworks',
  industry: 'Full-grain stitched leather bags and wallets',
  businessLocation: 'Chattogram',
  productName: 'Full-grain leather messenger bags and bifold wallets',
  category: 'Accessories & Leather Goods',
  primaryOffer: 'Lifetime stitch warranty with free Chattogram studio pickup',
  primaryObjective: 'Generate high-intent message inquiries from working professionals',
  desiredResult: '80 qualified bag and wallet inquiries in 21 days',
  ageRange: '25–50',
  location: 'Chattogram, Dhaka',
  totalBudget: 3_500_000,
  currency: 'BDT',
  targetDuration: '21 days',
  brandVoice: 'Confident and understated',
  brandPositioning: 'Hand-stitched in Chattogram with a lifetime stitch warranty',
  brandColors: ['Chestnut', 'Espresso'],
  preferredPlatforms: ['Facebook', 'Instagram'],
});
