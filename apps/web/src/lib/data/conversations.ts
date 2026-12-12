import type {
  Conversation,
  ConversationRead,
  ConversationState,
  DemoState,
  Message,
  Persona,
} from '@alias/contracts';
import {
  briefReadyText,
  cannedReplyText,
  emailReminderText,
  intakeCompleteText,
  intakeQuestions,
} from '@/mocks/intake-script';
import { DEMO_CLIENT_OWNER_ID } from '@/mocks/personas';
import {
  briefV1,
  kanchanBakeHouseFactsAfterIntake,
  knowledgeAfterIntake,
} from '@/mocks/scripted-outputs';
import { STORY_ORGANISATION_ID } from '@/mocks/story-script';
import {
  canSeeOrganisation,
  isStaff,
  requireClientMember,
  requireOrganisationAccess,
  requireSignedIn,
  requireStaff,
  sessionPersona,
} from './access';
import { DemoError } from './errors';
import { addKnowledgeFacts } from './knowledge';
import { copy, findById, nextId, replaceById, tick } from './records';
import { sessionFor } from './session-rules';
import { simulateWork } from './simulate-work';
import { commit, readState } from './store';

/**
 * Chats: the visitor's intake (`/chat`), the client's conversation (`/app/chat`) and the staff
 * inbox (`/admin/inbox`). The AI's replies are scripted (`src/mocks/intake-script.ts`).
 */

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────

type NewMessage = Pick<Message, 'author' | 'text'> &
  Partial<Pick<Message, 'staffId' | 'quickReplies'>>;

function addMessage(state: DemoState, conversationId: string, message: NewMessage): DemoState {
  const { state: ticked, now } = tick(state);
  const record: Message = {
    id: nextId('message', ticked.messages),
    conversationId,
    author: message.author,
    staffId: message.staffId ?? null,
    text: message.text,
    sentAt: now,
    quickReplies: message.quickReplies ?? [],
  };
  return { ...ticked, messages: [...ticked.messages, record] };
}

function messagesOf(state: DemoState, conversationId: string): Message[] {
  return state.messages.filter((message) => message.conversationId === conversationId);
}

/** A visitor's intake: a conversation with no organisation yet. */
function isIntake(conversation: Conversation): boolean {
  return conversation.organisationId === null;
}

/** The open intake conversation, if there is one. */
function findIntake(state: DemoState): Conversation | null {
  return state.conversations.find(isIntake) ?? null;
}

/** How many messages the AI has written in the intake (its questions, then "brief ready"). */
function intakeAiMessageCount(state: DemoState, conversationId: string): number {
  return messagesOf(state, conversationId).filter((message) => message.author === 'ai').length;
}

/**
 * Is the intake's brief ready, so the email step can show? Once the AI has asked every question
 * and said the brief is ready (`briefReadyText`). `applyCompleteIntake` and `getIntakeStatus`
 * both use this, so the rule lives in one place.
 */
function isIntakeBriefReady(state: DemoState, conversationId: string): boolean {
  return intakeAiMessageCount(state, conversationId) > intakeQuestions.length;
}

/** May this persona (or the signed-out visitor, `null`) see the conversation? */
function canSeeConversation(state: DemoState, persona: Persona | null, conversation: Conversation) {
  if (conversation.organisationId === null) return persona === null || isStaff(persona);
  return persona !== null && canSeeOrganisation(state, persona, conversation.organisationId);
}

function requireConversationAccess(state: DemoState, conversationId: string): Conversation {
  const conversation = findById(state.conversations, conversationId, 'conversation');
  const persona = sessionPersona(state);
  if (!canSeeConversation(state, persona, conversation)) {
    if (!persona) throw new DemoError('not_signed_in', 'Sign in to read this conversation.');
    throw new DemoError('forbidden', `${persona.name} has no access to this conversation.`);
  }
  return conversation;
}

function staffName(state: DemoState, staffId: string): string {
  return findById(state.personas, staffId, 'persona').name;
}

/** Latest message timestamp (`sentAt`) in a conversation, or `null` when empty. */
export function lastMessageAtOf(state: DemoState, conversationId: string): string | null {
  let latest: string | null = null;
  let latestMs = Number.NEGATIVE_INFINITY;
  for (const message of messagesOf(state, conversationId)) {
    const ms = Date.parse(message.sentAt);
    if (ms >= latestMs) {
      latestMs = ms;
      latest = message.sentAt;
    }
  }
  return latest;
}

/**
 * Whether `conversationId` is unread for `staffId`: true when at least one `client` message
 * has `sentAt` strictly later than that staff member's `lastReadAt` (or no read record yet).
 */
export function isConversationUnread(
  state: DemoState,
  conversationId: string,
  staffId: string,
): boolean {
  const read = state.conversationReads.find(
    (entry) => entry.conversationId === conversationId && entry.staffId === staffId,
  );
  const lastReadMs = read ? Date.parse(read.lastReadAt) : Number.NEGATIVE_INFINITY;
  return messagesOf(state, conversationId).some(
    (message) => message.author === 'client' && Date.parse(message.sentAt) > lastReadMs,
  );
}

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

/** A visitor starts the free chat: a new conversation and the AI's first question. */
export function applyStartIntake(state: DemoState): DemoState {
  if (sessionPersona(state)) {
    throw new DemoError(
      'invalid_transition',
      "A signed-in persona chats in their organisation's conversation (/app/chat, D7), not a new intake.",
    );
  }
  if (findIntake(state)) {
    throw new DemoError('invalid_transition', 'An intake conversation is already open.');
  }
  const conversation: Conversation = {
    id: nextId('conversation', state.conversations),
    organisationId: null,
    runId: null,
    channel: 'website',
    state: 'ai_handling',
    assignedStaffId: null,
  };
  const withConversation = { ...state, conversations: [...state.conversations, conversation] };
  const [firstQuestion] = intakeQuestions;
  if (!firstQuestion) throw new Error('The intake script has no questions.');
  return addMessage(withConversation, conversation.id, {
    author: 'ai',
    text: firstQuestion.text,
    quickReplies: firstQuestion.quickReplies,
  });
}

/**
 * Adds the signed-in persona's message (or the visitor's, in the intake). The AI's answer is a
 * separate step, `applyAiReply`, so the app can show the typing indicator in between.
 *
 * - The visitor may write only in the intake.
 * - A client writes in their organisation's conversation.
 * - Staff write only after taking the conversation over (the composer is disabled before).
 */
export function applySendMessage(
  state: DemoState,
  input: { conversationId: string; text: string },
): DemoState {
  const text = input.text.trim();
  if (text.length === 0) throw new DemoError('invalid_input', 'A message needs some text.');
  const conversation = requireConversationAccess(state, input.conversationId);
  const persona = sessionPersona(state);

  if (persona && isStaff(persona)) {
    if (conversation.state !== 'staff_handling' || conversation.assignedStaffId !== persona.id) {
      throw new DemoError(
        'invalid_transition',
        'Take the conversation over before replying: the AI or another staff member is answering.',
      );
    }
    return addMessage(state, conversation.id, { author: 'staff', staffId: persona.id, text });
  }
  return addMessage(state, conversation.id, { author: 'client', text });
}

/**
 * The scripted AI answers the client's last message, if the AI is handling the conversation and
 * the last message is the client's. Otherwise nothing changes (the AI stays silent while staff
 * handle it).
 *
 * In the intake: the next question, then "your brief is ready, what's your email?", then a
 * reminder to give the email. After the intake: the one canned reply.
 */
export function applyAiReply(state: DemoState, input: { conversationId: string }): DemoState {
  const conversation = findById(state.conversations, input.conversationId, 'conversation');
  const lastMessage = messagesOf(state, conversation.id).at(-1);
  if (conversation.state !== 'ai_handling' || lastMessage?.author !== 'client') return state;

  if (!isIntake(conversation)) {
    return addMessage(state, conversation.id, { author: 'ai', text: cannedReplyText });
  }
  // Count what the AI has said, not what the client sent: the intake opens with question 1, so
  // the AI's n-th reply is question n + 1. Two quick replies tapped during one "typing" delay get
  // one reply (the second finds the AI's message last), so no question is ever skipped.
  const asked = intakeAiMessageCount(state, conversation.id);
  const nextQuestion = intakeQuestions[asked];
  if (nextQuestion) {
    return addMessage(state, conversation.id, {
      author: 'ai',
      text: nextQuestion.text,
      quickReplies: nextQuestion.quickReplies,
    });
  }
  const text = asked === intakeQuestions.length ? briefReadyText : emailReminderText;
  return addMessage(state, conversation.id, { author: 'ai', text });
}

/**
 * The intake's email step: signs the visitor in as the demo client owner (any non-blank email is
 * accepted, see `/chat` in the screen map), joins the conversation to Kanchan Bake House, creates
 * run 1 and brief v1, which goes straight to `staff_review` (D8).
 */
export function applyCompleteIntake(state: DemoState, input: { email: string }): DemoState {
  if (input.email.trim().length === 0) {
    throw new DemoError('invalid_input', 'Enter an email to continue.');
  }
  if (sessionPersona(state)) {
    throw new DemoError('invalid_transition', 'Already signed in: the intake is for visitors.');
  }
  const intake = findIntake(state);
  if (!intake)
    throw new DemoError('invalid_transition', 'There is no intake conversation to complete.');
  if (!isIntakeBriefReady(state, intake.id)) {
    throw new DemoError(
      'invalid_transition',
      'The intake is not finished: the brief is not ready yet.',
    );
  }

  const organisation = findById(state.organisations, STORY_ORGANISATION_ID, 'organisation');
  if (state.runs.some((run) => run.organisationId === organisation.id)) {
    throw new DemoError(
      'invalid_transition',
      `The intake is already complete: ${organisation.name} already has a run.`,
    );
  }
  const owner = findById(state.personas, DEMO_CLIENT_OWNER_ID, 'persona');

  const { state: ticked, now } = tick(state);
  const runId = nextId('run', ticked.runs);
  let next: DemoState = {
    ...ticked,
    runs: [
      ...ticked.runs,
      { id: runId, organisationId: organisation.id, number: 1, stage: 'brief', startedAt: now },
    ],
    briefs: [
      ...ticked.briefs,
      {
        id: nextId('brief', ticked.briefs),
        runId,
        version: 1,
        status: 'staff_review',
        approvals: [],
        businessName: organisation.name,
        ...structuredClone(briefV1),
      },
    ],
    conversations: replaceById(ticked.conversations, {
      ...intake,
      organisationId: organisation.id,
      runId,
    }),
    clientFacts: ticked.clientFacts.some((fact) => fact.organisationId === organisation.id)
      ? ticked.clientFacts.map((fact) =>
          fact.organisationId === organisation.id
            ? structuredClone(kanchanBakeHouseFactsAfterIntake)
            : fact,
        )
      : [...ticked.clientFacts, structuredClone(kanchanBakeHouseFactsAfterIntake)],
    session: sessionFor(ticked, owner, organisation.id),
  };
  next = addMessage(next, intake.id, { author: 'ai', text: intakeCompleteText });
  return addKnowledgeFacts(next, organisation.id, knowledgeAfterIntake);
}

/** Staff take over: the AI goes quiet, the staff member answers (adds a `system` message). */
export function applyTakeOverConversation(
  state: DemoState,
  input: { conversationId: string },
): DemoState {
  const conversation = findById(state.conversations, input.conversationId, 'conversation');
  const persona = requireStaff(state, conversation.organisationId);
  if (conversation.state === 'staff_handling') {
    throw new DemoError(
      'invalid_transition',
      `${staffName(state, conversation.assignedStaffId ?? persona.id)} is already answering this conversation.`,
    );
  }
  const updated: Conversation = {
    ...conversation,
    state: 'staff_handling',
    assignedStaffId: persona.id,
  };
  return addMessage(
    { ...state, conversations: replaceById(state.conversations, updated) },
    conversation.id,
    { author: 'system', text: `${persona.name} from Alias took over the conversation` },
  );
}

/** Staff hand the conversation back to the AI (adds a `system` message). */
export function applyHandBackConversation(
  state: DemoState,
  input: { conversationId: string },
): DemoState {
  const conversation = findById(state.conversations, input.conversationId, 'conversation');
  const persona = requireStaff(state, conversation.organisationId);
  if (conversation.state !== 'staff_handling') {
    throw new DemoError(
      'invalid_transition',
      'Only a conversation a staff member took over can be handed back to the AI.',
    );
  }
  const updated: Conversation = { ...conversation, state: 'ai_handling', assignedStaffId: null };
  return addMessage(
    { ...state, conversations: replaceById(state.conversations, updated) },
    conversation.id,
    { author: 'system', text: `${persona.name} handed the conversation back to the AI` },
  );
}

/** A signed-in client starts a conversation for a workspace that has none yet. */
export function applyStartClientConversation(
  state: DemoState,
  input: { organisationId: string },
): DemoState {
  requireClientMember(state, input.organisationId);
  if (state.conversations.some((c) => c.organisationId === input.organisationId)) {
    throw new DemoError(
      'invalid_transition',
      'This workspace already has a conversation with Alias.',
    );
  }
  const organisation = findById(state.organisations, input.organisationId, 'organisation');
  const conversation: Conversation = {
    id: nextId('conversation', state.conversations),
    organisationId: organisation.id,
    runId: null,
    channel: 'website',
    state: 'ai_handling',
    assignedStaffId: null,
  };
  const withConversation = { ...state, conversations: [...state.conversations, conversation] };
  return addMessage(withConversation, conversation.id, {
    author: 'ai',
    text: `Hi! Tell me what you want to promote for ${organisation.name} and I will help put together your campaign brief.`,
  });
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

export async function startIntake(): Promise<Conversation> {
  const next = commit(applyStartIntake);
  return copy(findIntake(next) as Conversation);
}

export async function startClientConversation(input: {
  organisationId: string;
}): Promise<Conversation> {
  const next = commit((state) => applyStartClientConversation(state, input));
  const created = next.conversations.find((c) => c.organisationId === input.organisationId);
  return copy(created as Conversation);
}

/**
 * Sends a message. When the AI is handling the conversation and the sender is the client, the AI
 * "types" (the shared delay) and then answers.
 */
export async function sendMessage(input: { conversationId: string; text: string }): Promise<void> {
  const next = commit((state) => applySendMessage(state, input));
  const conversation = findById(next.conversations, input.conversationId, 'conversation');
  const sentByClient = next.messages.at(-1)?.author === 'client';
  if (conversation.state === 'ai_handling' && sentByClient) {
    await simulateWork('reply');
    commit((state) => applyAiReply(state, { conversationId: input.conversationId }));
  }
}

export async function completeIntake(input: { email: string }): Promise<void> {
  commit((state) => applyCompleteIntake(state, input));
}

export async function takeOverConversation(input: { conversationId: string }): Promise<void> {
  commit((state) => applyTakeOverConversation(state, input));
}

export async function handBackConversation(input: { conversationId: string }): Promise<void> {
  commit((state) => applyHandBackConversation(state, input));
}

/**
 * Marks a conversation read for the signed-in staff member using `state.clock` without advancing
 * the demo clock.
 */
export function applyMarkConversationRead(
  state: DemoState,
  input: { conversationId: string },
): DemoState {
  const staff = requireStaff(state, null);
  requireConversationAccess(state, input.conversationId);
  const nextRead: ConversationRead = {
    conversationId: input.conversationId,
    staffId: staff.id,
    lastReadAt: state.clock,
  };
  const existing = state.conversationReads.findIndex(
    (entry) => entry.conversationId === input.conversationId && entry.staffId === staff.id,
  );
  if (existing === -1) {
    return { ...state, conversationReads: [...state.conversationReads, nextRead] };
  }
  const current = state.conversationReads[existing];
  if (current && current.lastReadAt === state.clock) return state;
  const conversationReads = [...state.conversationReads];
  conversationReads[existing] = nextRead;
  return { ...state, conversationReads };
}

export async function markConversationRead(input: { conversationId: string }): Promise<void> {
  commit((state) => applyMarkConversationRead(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

/** The visitor's open intake conversation (`/chat`), or `null`. Not for signed-in clients (D7). */
export async function getIntakeConversation(): Promise<Conversation | null> {
  const state = readState();
  const intake = findIntake(state);
  if (!intake || !canSeeConversation(state, sessionPersona(state), intake)) return null;
  return copy(intake);
}

/** Where the visitor's intake is: still `asking`, or `brief_ready` (show the email step). */
export type IntakeStatus = 'asking' | 'brief_ready';

/** The visitor's open intake's status (`/chat`), or `null` when there is no intake to show. */
export async function getIntakeStatus(): Promise<IntakeStatus | null> {
  const state = readState();
  const intake = findIntake(state);
  if (!intake || !canSeeConversation(state, sessionPersona(state), intake)) return null;
  return isIntakeBriefReady(state, intake.id) ? 'brief_ready' : 'asking';
}

/** A staff member as a conversation shows them: the name on their messages, nothing more. */
export type ConversationStaff = { id: string; name: string };

/**
 * The staff who wrote in the conversation or are assigned to it, for the names on their bubbles.
 * A client can't read the staff list (`listStaff`), so this returns only `{ id, name }`, and only
 * for a conversation the persona may see: it is never a way to list staff.
 */
export async function getConversationStaff(conversationId: string): Promise<ConversationStaff[]> {
  const state = readState();
  const conversation = requireConversationAccess(state, conversationId);
  const ids = new Set<string>();
  if (conversation.assignedStaffId) ids.add(conversation.assignedStaffId);
  for (const message of messagesOf(state, conversationId)) {
    if (message.author === 'staff' && message.staffId) ids.add(message.staffId);
  }
  return [...ids].map((id) => ({ id, name: staffName(state, id) }));
}

/** A conversation by id, or `null`. Throws `forbidden` for one the persona may not see. */
export async function getConversation(conversationId: string): Promise<Conversation | null> {
  const state = readState();
  if (!state.conversations.some((conversation) => conversation.id === conversationId)) return null;
  return copy(requireConversationAccess(state, conversationId));
}

/** The organisation's conversation (`/app/chat`), or `null` when it has none yet. */
export async function getOrganisationConversation(
  organisationId: string,
): Promise<Conversation | null> {
  const state = readState();
  // Access first: "no conversation" must not leak for an organisation the persona can't see.
  requireOrganisationAccess(state, organisationId);
  const conversation = state.conversations.find((c) => c.organisationId === organisationId);
  return copy(conversation ?? null);
}

/** A conversation's messages, oldest first. */
export async function getMessages(conversationId: string): Promise<Message[]> {
  const state = readState();
  requireConversationAccess(state, conversationId);
  return copy(messagesOf(state, conversationId));
}

/** Every conversation the signed-in persona may see (the inbox list for staff). */
export async function listConversations(): Promise<Conversation[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  return copy(state.conversations.filter((c) => canSeeConversation(state, persona, c)));
}

export type InboxConversationItem = {
  conversation: Conversation;
  unread: boolean;
  lastMessageAt: string | null;
};

/**
 * Staff inbox items sorted newest first by last message timestamp (tie-broken by id), each with
 * its per-staff `unread` flag.
 */
export async function listInboxConversations(): Promise<InboxConversationItem[]> {
  const state = readState();
  const staff = requireStaff(state, null);
  const visible = state.conversations.filter((c) => canSeeConversation(state, staff, c));
  const items = visible.map((conversation) => ({
    conversation: copy(conversation),
    unread: isConversationUnread(state, conversation.id, staff.id),
    lastMessageAt: lastMessageAtOf(state, conversation.id),
  }));
  return items.sort((a, b) => {
    const bMs = b.lastMessageAt ? Date.parse(b.lastMessageAt) : Number.NEGATIVE_INFINITY;
    const aMs = a.lastMessageAt ? Date.parse(a.lastMessageAt) : Number.NEGATIVE_INFINITY;
    if (bMs !== aMs) return bMs - aMs;
    return a.conversation.id.localeCompare(b.conversation.id);
  });
}

export type InboxSuggestionView =
  | { kind: 'empty' }
  | { kind: 'awaiting_client'; lastStaffMessage: Message }
  | { kind: 'ai_answering' }
  | { kind: 'reply_needed'; latestClient: Message };

/**
 * Derives the staff Inbox Suggestions state in strict priority order (a -> d), ignoring
 * `system` notices so takeover/status messages never mask who spoke last.
 */
export function inboxSuggestionsOf({
  conversationState,
  messages,
}: {
  conversationState: ConversationState;
  messages: readonly Message[];
}): InboxSuggestionView {
  const nonSystem = messages.filter((message) => message.author !== 'system');
  const lastNonSystem = nonSystem.at(-1) ?? null;
  const latestClient = nonSystem.findLast((message) => message.author === 'client') ?? null;

  if (!latestClient) {
    return { kind: 'empty' };
  }
  if (lastNonSystem?.author === 'staff') {
    return { kind: 'awaiting_client', lastStaffMessage: lastNonSystem };
  }
  if (conversationState === 'ai_handling') {
    return { kind: 'ai_answering' };
  }
  return { kind: 'reply_needed', latestClient };
}
