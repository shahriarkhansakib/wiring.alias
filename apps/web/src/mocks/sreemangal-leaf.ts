import type {
  Brief,
  ClientFacts,
  Conversation,
  KnowledgeFact,
  Message,
  Run,
} from '@alias/contracts';
import { daysFromBase, minutesFromBase } from './demo-clock';
import { emptyClientFacts, ORG_SREEMANGAL_LEAF } from './organisations';

/**
 * Sreemangal Leaf Co. (Sreemangal): assigned to Tanvir (D2), website conversation waiting for
 * staff, run 1 at `brief` stage with Brief v1 in `staff_review`, Meta not connected.
 */
const RUN = 'run-sreemangal-1';

export const sreemangalRun: Run = {
  id: RUN,
  organisationId: ORG_SREEMANGAL_LEAF,
  number: 1,
  stage: 'brief',
  startedAt: daysFromBase(-2),
};

export const SREEMANGAL_CONVERSATION = 'conversation-sreemangal';

export const sreemangalConversation: Conversation = {
  id: SREEMANGAL_CONVERSATION,
  organisationId: ORG_SREEMANGAL_LEAF,
  runId: RUN,
  channel: 'website',
  state: 'waiting_for_staff',
  assignedStaffId: null,
};

export const sreemangalMessages: Message[] = [
  {
    id: 'message-sreemangal-1',
    conversationId: SREEMANGAL_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'We sell single-estate orthodox teas and herbal tins from Sreemangal with a ৳25,000 test budget for 14 days.',
    sentAt: minutesFromBase(-24 * 60 - 2),
    quickReplies: [],
  },
  {
    id: 'message-sreemangal-2',
    conversationId: SREEMANGAL_CONVERSATION,
    author: 'ai',
    staffId: null,
    text: 'Thank you! Your campaign brief v1 is ready for an Alias strategist to review, and I have flagged your shipping question for the team.',
    sentAt: minutesFromBase(-24 * 60 - 1),
    quickReplies: [],
  },
  {
    id: 'message-sreemangal-3',
    conversationId: SREEMANGAL_CONVERSATION,
    author: 'system',
    staffId: null,
    text: 'Waiting for an Alias team member',
    sentAt: daysFromBase(-1),
    quickReplies: [],
  },
];

export const sreemangalBrief: Brief = {
  id: 'brief-sreemangal-1-v1',
  runId: RUN,
  version: 1,
  status: 'staff_review',
  approvals: [],
  businessName: 'Sreemangal Leaf Co.',
  offer: 'Single-estate orthodox black tea and lemongrass-ginger tins in gift boxes',
  goal: 'Drive website and WhatsApp/message orders from tea lovers across Dhaka and Chattogram',
  audience: {
    areas: ['Dhaka', 'Chattogram', 'Sylhet'],
    ageRange: { min: 24, max: 55 },
    interests: ['Artisan tea', 'Gourmet food', 'Corporate gifts'],
  },
  budget: 2_500_000,
  durationDays: 14,
  keyMessage: 'Fresh-picked Sreemangal estate teas, sealed within 48 hours of harvest',
  tone: 'Warm and grounded',
};

export const sreemangalKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-sreemangal-1',
    organisationId: ORG_SREEMANGAL_LEAF,
    statement: 'Whole-leaf batches are nitrogen-flushed in Sreemangal tins within 48 hours.',
    source: 'chat',
    learnedAt: daysFromBase(-1),
  },
];

export const sreemangalClientFacts: ClientFacts = emptyClientFacts(ORG_SREEMANGAL_LEAF, {
  companyName: 'Sreemangal Leaf Co.',
  industry: 'Single-estate orthodox teas and herbal blends',
  businessLocation: 'Sreemangal',
  productName: 'Single-estate orthodox tea and herbal gift tins',
  category: 'Food & Beverage',
  primaryOffer: 'Free Dhaka delivery on orders of two or more gift tins',
  primaryObjective: 'Drive website and message orders from tea lovers across Dhaka and Chattogram',
  desiredResult: '120 gift-tin orders in two weeks',
  ageRange: '24–55',
  location: 'Dhaka, Chattogram, Sylhet',
  totalBudget: 2_500_000,
  currency: 'BDT',
  targetDuration: '14 days',
  brandVoice: 'Warm and grounded',
  brandPositioning: 'Fresh-picked Sreemangal estate teas, sealed within 48 hours',
  brandColors: ['Forest green', 'Cream'],
  preferredPlatforms: ['Facebook', 'Instagram'],
});
