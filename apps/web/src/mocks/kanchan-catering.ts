import type { Conversation, Message } from '@alias/contracts';
import { minutesFromBase } from './demo-clock';
import { ORG_KANCHAN_CATERING } from './organisations';

/**
 * Kanchan Catering, Farzana's second organisation (D2): one conversation waiting for staff, no
 * run, no brief, Meta not connected. It shows the workspace switcher and the empty states.
 */
export const KANCHAN_CATERING_CONVERSATION = 'conversation-kanchan-catering';

export const kanchanCateringConversation: Conversation = {
  id: KANCHAN_CATERING_CONVERSATION,
  organisationId: ORG_KANCHAN_CATERING,
  runId: null,
  channel: 'whatsapp',
  state: 'waiting_for_staff',
  assignedStaffId: null,
};

export const kanchanCateringMessages: Message[] = [
  {
    id: 'message-kanchan-catering-1',
    conversationId: KANCHAN_CATERING_CONVERSATION,
    author: 'client',
    staffId: null,
    text: 'Hello! We cater weddings and holud events in Dhaka. Can Alias help us get bookings for the winter season?',
    sentAt: minutesFromBase(-15 * 60),
    quickReplies: [],
  },
  {
    id: 'message-kanchan-catering-2',
    conversationId: KANCHAN_CATERING_CONVERSATION,
    author: 'ai',
    staffId: null,
    text: 'Thanks for asking! Event catering needs a closer look, so I have asked a member of the Alias team to join this conversation.',
    sentAt: minutesFromBase(-15 * 60 + 1),
    quickReplies: [],
  },
  {
    id: 'message-kanchan-catering-3',
    conversationId: KANCHAN_CATERING_CONVERSATION,
    author: 'system',
    staffId: null,
    text: 'Waiting for an Alias team member',
    sentAt: minutesFromBase(-15 * 60 + 1),
    quickReplies: [],
  },
];
