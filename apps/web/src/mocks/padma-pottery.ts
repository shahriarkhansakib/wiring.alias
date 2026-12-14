import type { ClientFacts, Conversation, KnowledgeFact, Message } from '@alias/contracts';
import { minutesFromBase } from './demo-clock';
import { emptyClientFacts, ORG_PADMA_POTTERY } from './organisations';

/**
 * Padma Pottery House (Rajshahi): website intake conversation still in `ai_handling` with no
 * run yet (Kanchan Catering precedent), partial ClientFacts, and Meta not connected. No operator
 * is assigned, so only the admin sees it (D2).
 */
export const PADMA_CONVERSATION = 'conversation-padma';

export const padmaConversation: Conversation = {
  id: PADMA_CONVERSATION,
  organisationId: ORG_PADMA_POTTERY,
  runId: null,
  channel: 'website',
  state: 'ai_handling',
  assignedStaffId: null,
};

export const padmaMessages: Message[] = [
  {
    id: 'message-padma-1',
    conversationId: PADMA_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'Hello! We make handcrafted terracotta dinnerware and planters in Rajshahi and want to reach Dhaka buyers.',
    sentAt: minutesFromBase(-122),
    quickReplies: [],
  },
  {
    id: 'message-padma-2',
    conversationId: PADMA_CONVERSATION,
    author: 'ai',
    staffId: null,
    text: 'Great, I can help shape your campaign brief. Which products do you want to spotlight first?',
    sentAt: minutesFromBase(-121),
    quickReplies: ['Dinnerware sets', 'Garden planters', 'Both'],
  },
  {
    id: 'message-padma-3',
    conversationId: PADMA_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'Both dinnerware sets and planters, especially wedding gift hampers.',
    sentAt: minutesFromBase(-120),
    quickReplies: [],
  },
];

export const padmaKnowledgeFacts: KnowledgeFact[] = [
  {
    id: 'knowledge-fact-padma-1',
    organisationId: ORG_PADMA_POTTERY,
    statement: 'Kiln-fired in Rajshahi; double-boxed for courier delivery to Dhaka.',
    source: 'chat',
    learnedAt: minutesFromBase(-120),
  },
];

export const padmaClientFacts: ClientFacts = emptyClientFacts(ORG_PADMA_POTTERY, {
  companyName: 'Padma Pottery House',
  industry: 'Handcrafted terracotta dinnerware and planters',
  businessLocation: 'Rajshahi',
  productName: 'Terracotta dinnerware sets and planters',
  category: 'Home & Kitchen',
  primaryObjective: 'More message inquiries from Dhaka households and gift buyers',
  location: 'Dhaka, Rajshahi',
});
