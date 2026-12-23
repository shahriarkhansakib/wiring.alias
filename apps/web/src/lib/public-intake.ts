import {
  KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH,
  MESSAGE_TEXT_MAX_LENGTH,
  type Message,
  MessageSchema,
} from '@alias/contracts';
import { createClientCampaign, fetchClientCampaigns } from './client-campaigns-api';
import {
  createChatKnowledgeFact,
  fetchOrganisationConversations,
  notifyClientChatUpdated,
  sendConversationMessage,
  startOrganisationConversation,
} from './client-chat-api';

export const PUBLIC_INTAKE_STORAGE_KEY = 'alias.publicIntake:v1';

export type PublicIntakeQuestion = {
  key: string;
  label: string;
  text: string;
  quickReplies: string[];
};

export const PUBLIC_INTAKE_QUESTIONS: PublicIntakeQuestion[] = [
  {
    key: 'product',
    label: 'What they sell',
    text: "Hi, I'm Alias. I help businesses in Bangladesh get more customers from Facebook and Instagram ads. To start, what do you sell?",
    quickReplies: ['Custom cakes', 'Cookie boxes', 'Something else'],
  },
  {
    key: 'goal',
    label: 'Campaign goal',
    text: 'Lovely! What would you like your ads to bring you?',
    quickReplies: [
      'More orders through Facebook and Instagram messages',
      'More people knowing my brand',
    ],
  },
  {
    key: 'delivery',
    label: 'Delivery areas',
    text: 'Where do you deliver?',
    quickReplies: ['Dhanmondi, Mohammadpur and Lalmatia', 'All of Dhaka'],
  },
  {
    key: 'budget',
    label: 'Budget and duration',
    text: 'How much would you like to spend on ads, and for how long?',
    quickReplies: ['৳30,000 for 14 days', '৳15,000 for 7 days'],
  },
];

export const BRIEF_READY_TEXT =
  'Thank you! I have everything I need to write your brief. What email should I use for your account? The Alias team will check the brief before you see it.';

export const PUBLIC_INTAKE_CONVERSATION_ID = 'public-intake-draft';

export type PublicIntakeStatus = 'asking' | 'brief_ready' | 'pending_signup';

export type PublicIntakeState = {
  status: PublicIntakeStatus;
  messages: Message[];
  email: string | null;
  persistedOrganisationId?: string | null;
  persistedCampaignId?: string | null;
  persistedConversationId?: string | null;
  persistedTranscript?: boolean;
  persistedFactsCount?: number;
};

function parseStoredPublicIntake(rawValue: unknown): PublicIntakeState | null {
  if (!rawValue || typeof rawValue !== 'object') return null;
  const candidate = rawValue as Record<string, unknown>;
  if (
    candidate.status !== 'asking' &&
    candidate.status !== 'brief_ready' &&
    candidate.status !== 'pending_signup'
  ) {
    return null;
  }
  if (!Array.isArray(candidate.messages) || candidate.messages.length === 0) {
    return null;
  }
  const messages: Message[] = [];
  for (const item of candidate.messages) {
    const parsed = MessageSchema.safeParse(item);
    if (!parsed.success) return null;
    messages.push(parsed.data);
  }
  const email =
    candidate.email === null || typeof candidate.email === 'string' ? candidate.email : null;

  return {
    status: candidate.status,
    messages,
    email,
    persistedOrganisationId:
      typeof candidate.persistedOrganisationId === 'string'
        ? candidate.persistedOrganisationId
        : null,
    persistedCampaignId:
      typeof candidate.persistedCampaignId === 'string' ? candidate.persistedCampaignId : null,
    persistedConversationId:
      typeof candidate.persistedConversationId === 'string'
        ? candidate.persistedConversationId
        : null,
    persistedTranscript:
      typeof candidate.persistedTranscript === 'boolean'
        ? candidate.persistedTranscript
        : undefined,
    persistedFactsCount:
      typeof candidate.persistedFactsCount === 'number' &&
      Number.isInteger(candidate.persistedFactsCount) &&
      candidate.persistedFactsCount >= 0
        ? candidate.persistedFactsCount
        : undefined,
  };
}

export function isValidIntakeEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function createInitialPublicIntake(now: Date = new Date()): PublicIntakeState {
  const firstQuestion = PUBLIC_INTAKE_QUESTIONS[0];
  if (!firstQuestion) {
    throw new Error('PUBLIC_INTAKE_QUESTIONS must not be empty');
  }
  return {
    status: 'asking',
    email: null,
    messages: [
      {
        id: 'intake-msg-1',
        conversationId: PUBLIC_INTAKE_CONVERSATION_ID,
        author: 'ai',
        staffId: null,
        text: firstQuestion.text,
        sentAt: now.toISOString(),
        quickReplies: [...firstQuestion.quickReplies],
      },
    ],
  };
}

export function loadPublicIntake(): PublicIntakeState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUBLIC_INTAKE_STORAGE_KEY);
    if (!raw) return null;
    return parseStoredPublicIntake(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function savePublicIntake(state: PublicIntakeState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PUBLIC_INTAKE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or blocked storage errors.
  }
}

export function clearPublicIntake(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PUBLIC_INTAKE_STORAGE_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

export function hasPendingPublicIntake(): boolean {
  const state = loadPublicIntake();
  if (!state) return false;
  return state.messages.some((message) => message.author === 'client');
}

export function applyVisitorAnswer(
  state: PublicIntakeState,
  rawText: string,
  now: Date = new Date(),
): PublicIntakeState {
  const trimmed = rawText.trim();
  if (trimmed.length === 0 || state.status !== 'asking') {
    return state;
  }

  const clientCountBefore = state.messages.filter((m) => m.author === 'client').length;
  const nextIndex = clientCountBefore + 1;
  const clientMsg: Message = {
    id: `intake-msg-${state.messages.length + 1}`,
    conversationId: PUBLIC_INTAKE_CONVERSATION_ID,
    author: 'client',
    staffId: null,
    text: trimmed,
    sentAt: now.toISOString(),
    quickReplies: [],
  };

  const nextQuestion = PUBLIC_INTAKE_QUESTIONS[nextIndex];
  const aiTimestamp = new Date(now.getTime() + 1).toISOString();
  const aiMsg: Message = nextQuestion
    ? {
        id: `intake-msg-${state.messages.length + 2}`,
        conversationId: PUBLIC_INTAKE_CONVERSATION_ID,
        author: 'ai',
        staffId: null,
        text: nextQuestion.text,
        sentAt: aiTimestamp,
        quickReplies: [...nextQuestion.quickReplies],
      }
    : {
        id: `intake-msg-${state.messages.length + 2}`,
        conversationId: PUBLIC_INTAKE_CONVERSATION_ID,
        author: 'ai',
        staffId: null,
        text: BRIEF_READY_TEXT,
        sentAt: aiTimestamp,
        quickReplies: [],
      };

  return {
    ...state,
    status: nextQuestion ? 'asking' : 'brief_ready',
    messages: [...state.messages, clientMsg, aiMsg],
  };
}

export function markIntakePendingSignup(
  state: PublicIntakeState,
  rawEmail: string,
): PublicIntakeState {
  const trimmedEmail = rawEmail.trim();
  if (!isValidIntakeEmail(trimmedEmail)) {
    throw new Error('A valid email address is required');
  }
  return {
    ...state,
    email: trimmedEmail,
    status: 'pending_signup',
  };
}

/** Extracts visitor replies in chronological order. */
export function getVisitorIntakeAnswers(state: PublicIntakeState): string[] {
  return state.messages.filter((m) => m.author === 'client').map((m) => m.text.trim());
}

/** Builds a non-fabricated transcript summary of the visitor's intake answers for chat persistence. */
export function buildIntakeTranscriptText(state: PublicIntakeState): string {
  const answers = getVisitorIntakeAnswers(state);
  if (answers.length === 0) {
    return 'Website intake started.';
  }

  const lines = answers.map((answer, index) => {
    const question = PUBLIC_INTAKE_QUESTIONS[index];
    return question ? `- ${question.label}: ${answer}` : `- Answer ${index + 1}: ${answer}`;
  });
  const header = 'Website intake answers:';
  const joined = [header, ...lines].join('\n');
  if (joined.length <= MESSAGE_TEXT_MAX_LENGTH) {
    return joined;
  }
  return `${joined.slice(0, MESSAGE_TEXT_MAX_LENGTH - 1).trimEnd()}…`;
}

/** Builds non-fabricated knowledge statements (`source: 'chat'`) directly from the visitor's answers. */
export function buildIntakeKnowledgeStatements(state: PublicIntakeState): string[] {
  const answers = getVisitorIntakeAnswers(state);
  const statements: string[] = [];

  for (let i = 0; i < answers.length; i += 1) {
    const answer = answers[i];
    if (!answer) continue;
    const question = PUBLIC_INTAKE_QUESTIONS[i];
    const statement = question ? `${question.label}: ${answer}` : answer;
    statements.push(
      statement.length <= KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH
        ? statement
        : `${statement.slice(0, KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH - 1).trimEnd()}…`,
    );
  }

  return statements;
}

export type PersistIntakeDependencies = {
  fetchCampaigns: typeof fetchClientCampaigns;
  createCampaign: typeof createClientCampaign;
  fetchConversations: typeof fetchOrganisationConversations;
  startConversation: typeof startOrganisationConversation;
  sendMessage: typeof sendConversationMessage;
  createKnowledgeFact: typeof createChatKnowledgeFact;
};

const defaultPersistDeps: PersistIntakeDependencies = {
  fetchCampaigns: fetchClientCampaigns,
  createCampaign: createClientCampaign,
  fetchConversations: fetchOrganisationConversations,
  startConversation: startOrganisationConversation,
  sendMessage: sendConversationMessage,
  createKnowledgeFact: createChatKnowledgeFact,
};

const inFlightPersist = new Map<string, Promise<boolean>>();

/**
 * Persists a pending anonymous `/chat` intake once the user is authenticated and has an organisation.
 * Idempotent across retries and deduplicated per organisation to prevent duplicate submissions.
 */
export async function persistPendingPublicIntake(
  organisationId: string,
  organisationName: string,
  deps: PersistIntakeDependencies = defaultPersistDeps,
): Promise<boolean> {
  const existingPromise = inFlightPersist.get(organisationId);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    const initial = loadPublicIntake();
    if (!initial?.messages.some((m) => m.author === 'client')) {
      return false;
    }

    let current: PublicIntakeState = {
      ...initial,
      persistedOrganisationId: organisationId,
    };
    savePublicIntake(current);

    // 1. Ensure initial campaign exists (at `brief` stage) without fabricating brief content.
    let campaignId = current.persistedCampaignId ?? null;
    if (!campaignId) {
      const existingCampaigns = await deps.fetchCampaigns(organisationId);
      const firstCampaign = existingCampaigns[0];
      if (firstCampaign) {
        campaignId = firstCampaign.id;
      } else {
        const answers = getVisitorIntakeAnswers(current);
        const productHint = answers[0] ? ` (${answers[0].slice(0, 60)})` : '';
        const createdCampaign = await deps.createCampaign({
          organisationId,
          name: `${organisationName}${productHint}`.slice(0, 200),
        });
        campaignId = createdCampaign.id;
      }
      current = { ...current, persistedCampaignId: campaignId };
      savePublicIntake(current);
    }

    // 2. Ensure website conversation exists and append the intake transcript message once.
    let conversationId = current.persistedConversationId ?? null;
    if (!conversationId) {
      const conversations = await deps.fetchConversations(organisationId);
      const websiteConv = conversations.find((c) => c.channel === 'website') ?? conversations[0];
      if (websiteConv) {
        conversationId = websiteConv.id;
      } else {
        const started = await deps.startConversation(organisationId, 'website');
        conversationId = started.conversation.id;
      }
      current = { ...current, persistedConversationId: conversationId };
      savePublicIntake(current);
    }

    if (!current.persistedTranscript) {
      await deps.sendMessage(organisationId, conversationId, {
        text: buildIntakeTranscriptText(current),
      });
      current = { ...current, persistedTranscript: true };
      savePublicIntake(current);
    }

    // 3. Persist visitor answers as `chat` knowledge facts linked to the initial campaign.
    const statements = buildIntakeKnowledgeStatements(current);
    const startFactIndex = current.persistedFactsCount ?? 0;
    for (let idx = startFactIndex; idx < statements.length; idx += 1) {
      const statement = statements[idx];
      if (!statement) continue;
      await deps.createKnowledgeFact(organisationId, {
        campaignId,
        statement,
      });
      current = { ...current, persistedFactsCount: idx + 1 };
      savePublicIntake(current);
    }

    clearPublicIntake();
    notifyClientChatUpdated(organisationId);
    return true;
  })();

  inFlightPersist.set(organisationId, task);
  try {
    return await task;
  } finally {
    inFlightPersist.delete(organisationId);
  }
}
