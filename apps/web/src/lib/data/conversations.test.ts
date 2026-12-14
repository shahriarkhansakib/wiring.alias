import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrief } from './briefs';
import { buildCheckpoint } from './checkpoints';
import {
  completeIntake,
  getConversation,
  getConversationStaff,
  getIntakeConversation,
  getIntakeStatus,
  getMessages,
  getOrganisationConversation,
  handBackConversation,
  inboxSuggestionsOf,
  listConversations,
  listInboxConversations,
  markConversationRead,
  sendMessage,
  startIntake,
  takeOverConversation,
} from './conversations';
import { getCurrentRun } from './runs';
import { getSession, signIn, signOut } from './session';
import { commit, readState } from './store';
import { FARZANA, NUSRAT, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';
const CATERING_CONVERSATION = 'conversation-kanchan-catering';
const PADMA_CONVERSATION = 'conversation-padma';
const SREEMANGAL_CONVERSATION = 'conversation-sreemangal';
const KARNAFULI_CONVERSATION = 'conversation-karnafuli';
const BANANI_CONVERSATION = 'conversation-banani';
const UTTARA_CONVERSATION = 'conversation-uttara';
const GAZIPUR_CONVERSATION = 'conversation-gazipur';

async function intakeId(): Promise<string> {
  const intake = await getIntakeConversation();
  if (!intake) throw new Error('expected an intake conversation');
  return intake.id;
}

/** Answers the remaining intake questions with their first quick reply. */
async function finishIntake(): Promise<void> {
  const id = await intakeId();
  for (let i = 0; i < 4; i += 1) {
    const last = (await getMessages(id)).at(-1);
    if (!last?.quickReplies[0]) return;
    await sendMessage({ conversationId: id, text: last.quickReplies[0] });
  }
}

describe('conversations', () => {
  describe('happy paths', () => {
    it('a visitor starts the intake: the AI asks the first question with quick replies', async () => {
      await startAt('start');
      const conversation = await startIntake();
      expect(conversation).toMatchObject({ organisationId: null, state: 'ai_handling' });
      const [first] = await getMessages(conversation.id);
      expect(first).toMatchObject({ author: 'ai' });
      expect(first?.quickReplies).toContain('Custom cakes');
    });

    it('each answer gets the next scripted question, then the email request', async () => {
      await startAt('start');
      await startIntake();
      await finishIntake();
      const messages = await getMessages(await intakeId());
      expect(messages.map((m) => m.author)).toEqual([
        'ai',
        'client',
        'ai',
        'client',
        'ai',
        'client',
        'ai',
        'client',
        'ai',
      ]);
      expect(messages.at(-1)?.text).toContain('What email');
    });

    it('completeIntake signs in as Farzana, creates run 1 and brief v1 in staff_review (D8)', async () => {
      await startAt('intake_in_progress');
      await finishIntake();
      await completeIntake({ email: 'any.email@example.com' });

      const session = await getSession();
      expect(session).toMatchObject({
        persona: { id: 'persona-farzana' },
        selectedOrganisationId: KANCHAN,
      });
      const run = await getCurrentRun(KANCHAN);
      expect(run).toMatchObject({ number: 1, stage: 'brief' });
      const conversation = await getOrganisationConversation(KANCHAN);
      expect(conversation?.runId).toBe(run?.id);
      await signIn({ email: TANVIR });
      expect((await getBrief(run?.id ?? ''))?.status).toBe('staff_review');
    });

    it('staff take over (system message), reply, and hand back (system message)', async () => {
      await startAt('start', TANVIR);
      await takeOverConversation({ conversationId: CATERING_CONVERSATION });
      await sendMessage({
        conversationId: CATERING_CONVERSATION,
        text: 'Hello, I can help with that.',
      });
      await handBackConversation({ conversationId: CATERING_CONVERSATION });

      const messages = (await getMessages(CATERING_CONVERSATION)).slice(-3);
      expect(messages.map((m) => [m.author, m.text])).toEqual([
        ['system', 'Tanvir Hasan from Alias took over the conversation'],
        ['staff', 'Hello, I can help with that.'],
        ['system', 'Tanvir Hasan handed the conversation back to the AI'],
      ]);
      expect(messages[1]?.staffId).toBe('persona-tanvir');
      expect((await getConversation(CATERING_CONVERSATION))?.state).toBe('ai_handling');
    });

    it('after the intake, the AI answers a client with the one canned reply', async () => {
      await startAt('brief_in_staff_review', FARZANA);
      const conversation = await getOrganisationConversation(KANCHAN);
      await sendMessage({
        conversationId: conversation?.id ?? '',
        text: 'When will I see the brief?',
      });
      const last = (await getMessages(conversation?.id ?? '')).at(-1);
      expect(last).toMatchObject({
        author: 'ai',
        text: expect.stringContaining('Thanks for your message'),
      });
    });
  });

  describe('edge cases', () => {
    it('two answers sent while the AI is typing get one reply, and no question is skipped', async () => {
      await startAt('intake_in_progress');
      const id = await intakeId();
      // Two quick replies tapped inside one "typing" delay: both are sent before either reply.
      await Promise.all([
        sendMessage({ conversationId: id, text: 'Dhanmondi, Mohammadpur and Lalmatia' }),
        sendMessage({ conversationId: id, text: 'All of Dhaka' }),
      ]);
      const aiTexts = (await getMessages(id))
        .filter((message) => message.author === 'ai')
        .map((message) => message.text);
      expect(aiTexts).toHaveLength(4);
      expect(aiTexts.at(-1)).toBe('How much would you like to spend on ads, and for how long?');
      // The brief isn't ready until the last question is answered.
      await expect(completeIntake({ email: FARZANA })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('while staff handle a conversation the AI stays silent', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const id = (await getOrganisationConversation(KANCHAN))?.id ?? '';
      await takeOverConversation({ conversationId: id });
      await signIn({ email: FARZANA });
      await sendMessage({ conversationId: id, text: 'Are you there?' });
      expect((await getMessages(id)).at(-1)).toMatchObject({ author: 'client' });
    });

    it('a client writing in a conversation waiting for staff gets no AI reply', async () => {
      await startAt('start', FARZANA);
      await sendMessage({ conversationId: CATERING_CONVERSATION, text: 'Any news?' });
      expect((await getMessages(CATERING_CONVERSATION)).at(-1)?.author).toBe('client');
    });

    it('take over and hand back can repeat', async () => {
      await startAt('start', TANVIR);
      for (let i = 0; i < 2; i += 1) {
        await takeOverConversation({ conversationId: CATERING_CONVERSATION });
        await handBackConversation({ conversationId: CATERING_CONVERSATION });
      }
      const system = (await getMessages(CATERING_CONVERSATION)).filter(
        (m) => m.author === 'system',
      );
      expect(system).toHaveLength(5); // the fixture's "waiting" line plus four
    });

    it('a visitor writing again before the email step is reminded to give it', async () => {
      await startAt('start');
      await startIntake();
      await finishIntake();
      const id = await intakeId();
      await sendMessage({ conversationId: id, text: 'Hello?' });
      expect((await getMessages(id)).at(-1)?.text).toContain('enter your email');
    });

    it('keeps Bangla text and line breaks in a message, trimmed', async () => {
      await startAt('start', FARZANA);
      await sendMessage({ conversationId: CATERING_CONVERSATION, text: '  ধন্যবাদ!\nকাল কথা হবে।  ' });
      expect((await getMessages(CATERING_CONVERSATION)).at(-1)?.text).toBe('ধন্যবাদ!\nকাল কথা হবে।');
    });

    it('staff see the visitor’s intake in their list; the client does not', async () => {
      await startAt('intake_in_progress', TANVIR);
      expect((await listConversations()).some((c) => c.organisationId === null)).toBe(true);
      await signIn({ email: FARZANA });
      expect((await listConversations()).some((c) => c.organisationId === null)).toBe(false);
    });

    it('an organisation with no conversation yet gives null', async () => {
      await startAt('start', FARZANA);
      expect(await getOrganisationConversation(KANCHAN)).toBeNull();
    });
  });

  describe('error cases', () => {
    it('a signed-in persona can’t start an intake (D7)', async () => {
      await startAt('start', FARZANA);
      await expect(startIntake()).rejects.toMatchObject({ code: 'invalid_transition' });
    });

    it('a second intake can’t start while one is open', async () => {
      await startAt('intake_in_progress');
      await expect(startIntake()).rejects.toMatchObject({ code: 'invalid_transition' });
    });

    it('completeIntake before the last answer is invalid_transition', async () => {
      await startAt('intake_in_progress');
      await expect(completeIntake({ email: FARZANA })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('completeIntake with a blank email is invalid_input', async () => {
      await startAt('intake_in_progress');
      await finishIntake();
      await expect(completeIntake({ email: '   ' })).rejects.toMatchObject({
        code: 'invalid_input',
      });
    });

    it('completeIntake when Kanchan Bake House already has a run is invalid_transition', async () => {
      await startAt('results_in');
      await startIntake();
      await finishIntake();
      await expect(completeIntake({ email: FARZANA })).rejects.toMatchObject({
        code: 'invalid_transition',
        message: expect.stringContaining('already has a run'),
      });
    });

    it('staff can’t reply before taking over', async () => {
      await startAt('start', TANVIR);
      await expect(
        sendMessage({ conversationId: CATERING_CONVERSATION, text: 'Hi' }),
      ).rejects.toMatchObject({ code: 'invalid_transition' });
    });

    it('taking over twice is invalid_transition; handing back an AI conversation too', async () => {
      await startAt('start', TANVIR);
      await takeOverConversation({ conversationId: CATERING_CONVERSATION });
      await expect(
        takeOverConversation({ conversationId: CATERING_CONVERSATION }),
      ).rejects.toMatchObject({ code: 'invalid_transition' });
      await handBackConversation({ conversationId: CATERING_CONVERSATION });
      await expect(
        handBackConversation({ conversationId: CATERING_CONVERSATION }),
      ).rejects.toMatchObject({ code: 'invalid_transition' });
    });

    it('a client can’t take over a conversation (forbidden)', async () => {
      await startAt('start', FARZANA);
      await expect(
        takeOverConversation({ conversationId: CATERING_CONVERSATION }),
      ).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('an empty message is invalid_input', async () => {
      await startAt('start', FARZANA);
      await expect(
        sendMessage({ conversationId: CATERING_CONVERSATION, text: ' \n ' }),
      ).rejects.toMatchObject({
        code: 'invalid_input',
      });
    });

    it('a visitor can’t read or write a client’s conversation (not_signed_in)', async () => {
      await startAt('start');
      await expect(getMessages(CATERING_CONVERSATION)).rejects.toMatchObject({
        code: 'not_signed_in',
      });
      await signOut();
      await expect(
        sendMessage({ conversationId: CATERING_CONVERSATION, text: 'hi' }),
      ).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('an unknown conversation is null to read and not_found to write', async () => {
      await startAt('start', NUSRAT);
      expect(await getConversation('conversation-404')).toBeNull();
      await expect(
        sendMessage({ conversationId: 'conversation-404', text: 'hi' }),
      ).rejects.toMatchObject({
        code: 'not_found',
      });
    });
  });
});

describe('intake status and conversation staff (B1 reads)', () => {
  describe('happy paths', () => {
    it('the intake is asking until the last answer, then brief_ready', async () => {
      await startAt('intake_in_progress');
      expect(await getIntakeStatus()).toBe('asking');
      await finishIntake();
      expect(await getIntakeStatus()).toBe('brief_ready');
    });

    it("a client reads the name of the staff member who took over their organisation's chat", async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const conversation = await getOrganisationConversation(KANCHAN);
      if (!conversation) throw new Error('expected a conversation');
      await takeOverConversation({ conversationId: conversation.id });
      await sendMessage({ conversationId: conversation.id, text: 'Hello from Tanvir' });

      await signIn({ email: FARZANA });
      expect(await getConversationStaff(conversation.id)).toEqual([
        { id: 'persona-tanvir', name: 'Tanvir Hasan' },
      ]);
    });
  });

  describe('edge cases', () => {
    it('there is no intake status when no intake is open', async () => {
      await startAt('start');
      expect(await getIntakeStatus()).toBeNull();
    });

    it('a signed-in client gets no intake status (D7: they chat in /app/chat)', async () => {
      await startAt('intake_in_progress', FARZANA);
      expect(await getIntakeStatus()).toBeNull();
    });

    it('a conversation the AI handles has no staff', async () => {
      await startAt('brief_in_staff_review', FARZANA);
      const conversation = await getOrganisationConversation(KANCHAN);
      expect(await getConversationStaff(conversation?.id ?? '')).toEqual([]);
    });

    it('returns only id and name: no email or role (A3, never a way to list staff)', async () => {
      await startAt('intake_in_progress', TANVIR);
      const id = (await listConversations()).find((c) => c.organisationId === null)?.id ?? '';
      await takeOverConversation({ conversationId: id });
      const [staff] = await getConversationStaff(id);
      expect(Object.keys(staff ?? {}).sort()).toEqual(['id', 'name']);
    });

    it('lists only staff of this conversation, not every staff member', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const conversation = await getOrganisationConversation(KANCHAN);
      await takeOverConversation({ conversationId: conversation?.id ?? '' });
      await signIn({ email: NUSRAT });
      const names = (await getConversationStaff(conversation?.id ?? '')).map((s) => s.name);
      expect(names).toEqual(['Tanvir Hasan']);
    });
  });

  describe('error cases', () => {
    it("another organisation's conversation is forbidden", async () => {
      await startAt('results_in', 'rashed@shaplaweaves.example');
      await expect(getConversationStaff(CATERING_CONVERSATION)).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('an unknown conversation is not_found', async () => {
      await startAt('results_in', FARZANA);
      await expect(getConversationStaff('conversation-nowhere')).rejects.toMatchObject({
        code: 'not_found',
      });
    });
  });
});

describe('getOrganisationConversation (client-specific inbox resolution)', () => {
  const CATERING = 'org-kanchan-catering';
  const SHAPLA = 'org-shapla-weaves';

  describe('happy paths', () => {
    it('returns the matching conversation for Kanchan Catering, Shapla Weaves, and Kanchan Bake House', async () => {
      await startAt('start', NUSRAT);
      const catering = await getOrganisationConversation(CATERING);
      expect(catering?.id).toBe(CATERING_CONVERSATION);
      expect(catering?.organisationId).toBe(CATERING);

      const shapla = await getOrganisationConversation(SHAPLA);
      expect(shapla?.id).toBe('conversation-shapla');
      expect(shapla?.organisationId).toBe(SHAPLA);

      await startAt('brief_in_staff_review', TANVIR);
      const bakeHouse = await getOrganisationConversation(KANCHAN);
      expect(bakeHouse).not.toBeNull();
      expect(bakeHouse?.organisationId).toBe(KANCHAN);
      expect(bakeHouse?.id).not.toBe(CATERING_CONVERSATION);
    });
  });

  describe('edge cases', () => {
    it('returns null instead of falling back to another client when a client has no conversation yet', async () => {
      await startAt('start', NUSRAT);
      expect(await getOrganisationConversation(KANCHAN)).toBeNull();
    });
  });

  describe('error cases', () => {
    it('throws forbidden when an operator requests an unassigned client conversation', async () => {
      await startAt('start', TANVIR);
      await expect(getOrganisationConversation(SHAPLA)).rejects.toMatchObject({
        code: 'forbidden',
      });
    });
  });
});

describe('channels, newest-first order, and per-staff unread state', () => {
  const SHAPLA_CONVERSATION = 'conversation-shapla';

  describe('happy paths', () => {
    it('assigns channels: whatsapp for Kanchan Catering, messenger for Shapla Weaves, and website for visitor intake', async () => {
      await startAt('start', NUSRAT);
      const items = await listInboxConversations();
      expect(
        items.find((i) => i.conversation.id === CATERING_CONVERSATION)?.conversation.channel,
      ).toBe('whatsapp');
      expect(
        items.find((i) => i.conversation.id === SHAPLA_CONVERSATION)?.conversation.channel,
      ).toBe('messenger');

      await startAt('intake_in_progress', NUSRAT);
      const afterIntake = await listInboxConversations();
      expect(
        afterIntake.find((i) => i.conversation.organisationId === null)?.conversation.channel,
      ).toBe('website');
    });

    it('starts unread per staff, markConversationRead reads for that staff only without advancing the clock, and a new client message marks unread again', async () => {
      await startAt('start', NUSRAT);
      const nusratStart = await listInboxConversations();
      expect(nusratStart).toHaveLength(8);
      expect(nusratStart.filter((i) => i.unread)).toHaveLength(6);
      expect(nusratStart.find((i) => i.conversation.id === KARNAFULI_CONVERSATION)?.unread).toBe(
        false,
      );
      expect(nusratStart.find((i) => i.conversation.id === BANANI_CONVERSATION)?.unread).toBe(
        false,
      );

      await signIn({ email: TANVIR });
      const tanvirStart = await listInboxConversations();
      expect(tanvirStart.map((i) => i.conversation.id)).toEqual([
        CATERING_CONVERSATION,
        SREEMANGAL_CONVERSATION,
        GAZIPUR_CONVERSATION,
      ]);
      expect(tanvirStart[0]?.unread).toBe(true);
      expect(tanvirStart[1]?.unread).toBe(true);
      expect(tanvirStart[2]?.unread).toBe(false);

      const clockBefore = readState().clock;
      await markConversationRead({ conversationId: CATERING_CONVERSATION });
      expect(readState().clock).toBe(clockBefore);

      const tanvirAfterRead = await listInboxConversations();
      expect(tanvirAfterRead[0]?.unread).toBe(false);
      expect(tanvirAfterRead[1]?.unread).toBe(true);

      // Nusrat still sees Kanchan Catering as unread.
      await signIn({ email: NUSRAT });
      const nusratAfterTanvir = await listInboxConversations();
      expect(
        nusratAfterTanvir.find((i) => i.conversation.id === CATERING_CONVERSATION)?.unread,
      ).toBe(true);

      // Farzana sends a new message -> becomes unread again for Tanvir.
      await signIn({ email: FARZANA });
      await sendMessage({ conversationId: CATERING_CONVERSATION, text: 'Any update?' });
      await signIn({ email: TANVIR });
      expect((await listInboxConversations())[0]?.unread).toBe(true);
    });

    it('preserves instagram channel on listInboxConversations and keeps other counts intact when seeded locally on Shapla Weaves', async () => {
      await startAt('start', NUSRAT);
      expect(
        (await listInboxConversations()).filter((i) => i.conversation.channel === 'instagram'),
      ).toHaveLength(2);

      // Local test override only (never in mocks/): switch Shapla Weaves from messenger -> instagram.
      commit((state) => ({
        ...state,
        conversations: state.conversations.map((c) =>
          c.id === SHAPLA_CONVERSATION ? { ...c, channel: 'instagram' } : c,
        ),
      }));

      const items = await listInboxConversations();
      expect(items).toHaveLength(8);
      expect(items.filter((i) => i.unread)).toHaveLength(6);
      expect(items.filter((i) => i.conversation.channel === 'website')).toHaveLength(3);
      expect(items.filter((i) => i.conversation.channel === 'whatsapp')).toHaveLength(2);
      expect(items.filter((i) => i.conversation.channel === 'messenger')).toHaveLength(0);
      expect(items.filter((i) => i.conversation.channel === 'instagram')).toHaveLength(3);
      expect(
        items.find((i) => i.conversation.id === SHAPLA_CONVERSATION)?.conversation.channel,
      ).toBe('instagram');
    });

    it('derives the expected Inbox suggestions states for clients #1–#6 at start', () => {
      const state = buildCheckpoint('start');
      for (const [convId, expectedKind] of [
        [PADMA_CONVERSATION, 'ai_answering'],
        [SREEMANGAL_CONVERSATION, 'reply_needed'],
        [KARNAFULI_CONVERSATION, 'awaiting_client'],
        [BANANI_CONVERSATION, 'ai_answering'],
        [UTTARA_CONVERSATION, 'reply_needed'],
        [GAZIPUR_CONVERSATION, 'awaiting_client'],
      ] as const) {
        const conv = state.conversations.find((c) => c.id === convId);
        expect(conv).toBeDefined();
        if (!conv) continue;
        const msgs = state.messages.filter((m) => m.conversationId === conv.id);
        expect(inboxSuggestionsOf({ conversationState: conv.state, messages: msgs }).kind).toBe(
          expectedKind,
        );
      }
    });
  });

  describe('edge cases', () => {
    it('listInboxConversations sorts newest first by lastMessageAt regardless of state', async () => {
      await startAt('intake_in_progress', NUSRAT);
      const items = await listInboxConversations();
      expect(items.map((i) => i.conversation.organisationId)).toEqual([
        null,
        'org-padma-pottery',
        'org-kanchan-catering',
        'org-sreemangal-leaf',
        'org-karnafuli-leather',
        'org-banani-botanicals',
        'org-uttara-fitwear',
        'org-gazipur-nursery',
        'org-shapla-weaves',
      ]);
    });

    it('Padma Pottery House (run: null) does not interfere with visitor intake or completeIntake', async () => {
      await startAt('start');
      await startIntake();
      for (const answer of [
        'Custom cakes',
        'More orders through Facebook and Instagram messages',
        'Dhanmondi',
        '৳30,000 for 14 days',
      ]) {
        await sendMessage({
          conversationId: (await getIntakeConversation())?.id ?? '',
          text: answer,
        });
      }
      await completeIntake({ email: FARZANA });
      await signIn({ email: NUSRAT });
      const padma = await getOrganisationConversation('org-padma-pottery');
      expect(padma?.runId).toBeNull();
      expect(padma?.state).toBe('ai_handling');
      expect(await getOrganisationConversation(KANCHAN)).not.toBeNull();
    });

    it('AI and staff replies do not mark an already-read conversation unread', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const conv = await getOrganisationConversation(KANCHAN);
      if (!conv) throw new Error('Expected Kanchan Bake House conversation');
      await markConversationRead({ conversationId: conv.id });
      await takeOverConversation({ conversationId: conv.id });
      await sendMessage({ conversationId: conv.id, text: 'Looking at your brief now.' });
      const item = (await listInboxConversations()).find((i) => i.conversation.id === conv.id);
      expect(item?.unread).toBe(false);
    });
  });

  describe('error cases', () => {
    it('markConversationRead throws forbidden for clients and unassigned operators, not_found for unknown id, and not_signed_in when signed out', async () => {
      await startAt('start', FARZANA);
      await expect(
        markConversationRead({ conversationId: CATERING_CONVERSATION }),
      ).rejects.toMatchObject({ code: 'forbidden' });

      await signIn({ email: TANVIR });
      await expect(
        markConversationRead({ conversationId: SHAPLA_CONVERSATION }),
      ).rejects.toMatchObject({
        code: 'forbidden',
      });
      await expect(
        markConversationRead({ conversationId: 'no-such-conversation' }),
      ).rejects.toMatchObject({ code: 'not_found' });

      await signOut();
      await expect(
        markConversationRead({ conversationId: CATERING_CONVERSATION }),
      ).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('hides unassigned instagram conversations from operators (D2)', async () => {
      await startAt('start', NUSRAT);
      // Local test override only: switch unassigned Shapla Weaves to instagram.
      commit((state) => ({
        ...state,
        conversations: state.conversations.map((c) =>
          c.id === SHAPLA_CONVERSATION ? { ...c, channel: 'instagram' } : c,
        ),
      }));

      await signIn({ email: TANVIR });
      const tanvirItems = await listInboxConversations();
      expect(tanvirItems).toHaveLength(3);
      expect(tanvirItems.map((i) => i.conversation.channel)).toEqual([
        'whatsapp',
        'website',
        'whatsapp',
      ]);
      expect(tanvirItems.filter((i) => i.conversation.channel === 'instagram')).toHaveLength(0);
      for (const blockedId of [SHAPLA_CONVERSATION, BANANI_CONVERSATION, UTTARA_CONVERSATION]) {
        await expect(getConversation(blockedId)).rejects.toMatchObject({
          code: 'forbidden',
        });
      }
    });
  });
});

describe('inboxSuggestionsOf', () => {
  const msg = (id: string, author: 'client' | 'ai' | 'staff' | 'system', text: string) => ({
    id,
    conversationId: 'conv-1',
    author,
    staffId: author === 'staff' ? 'persona-tanvir' : null,
    text,
    sentAt: '2026-11-01T10:00:00+06:00',
    quickReplies: [],
  });

  describe('happy paths', () => {
    it('(a) returns empty when there are no client messages', () => {
      expect(
        inboxSuggestionsOf({
          conversationState: 'ai_handling',
          messages: [msg('m1', 'ai', 'Welcome!')],
        }),
      ).toEqual({ kind: 'empty' });
    });

    it('(b) returns awaiting_client when the last non-system message is from staff', () => {
      const staffMsg = msg('m2', 'staff', 'We are on it.');
      expect(
        inboxSuggestionsOf({
          conversationState: 'staff_handling',
          messages: [msg('m1', 'client', 'Hello'), staffMsg],
        }),
      ).toEqual({ kind: 'awaiting_client', lastStaffMessage: staffMsg });
    });

    it('(c) returns ai_answering when ai_handling and AI spoke last', () => {
      expect(
        inboxSuggestionsOf({
          conversationState: 'ai_handling',
          messages: [msg('m1', 'client', 'Need help'), msg('m2', 'ai', 'Tell me more')],
        }),
      ).toEqual({ kind: 'ai_answering' });
    });

    it('(d) returns reply_needed for waiting_for_staff even when AI sent a holding message last', () => {
      const clientMsg = msg('m1', 'client', 'Catering inquiry');
      expect(
        inboxSuggestionsOf({
          conversationState: 'waiting_for_staff',
          messages: [clientMsg, msg('m2', 'ai', 'Holding message')],
        }),
      ).toEqual({ kind: 'reply_needed', latestClient: clientMsg });
    });

    it('(d) returns reply_needed when staff took over (staff_handling) and has not replied yet', () => {
      const clientMsg = msg('m1', 'client', 'Need sarees campaign');
      expect(
        inboxSuggestionsOf({
          conversationState: 'staff_handling',
          messages: [
            clientMsg,
            msg('m2', 'ai', 'AI note'),
            msg('m3', 'system', 'Tanvir took over'),
          ],
        }),
      ).toEqual({ kind: 'reply_needed', latestClient: clientMsg });
    });

    it('(d) returns reply_needed targeting the latest client message after a prior staff reply', () => {
      const secondClient = msg('m3', 'client', 'Follow-up question');
      expect(
        inboxSuggestionsOf({
          conversationState: 'staff_handling',
          messages: [msg('m1', 'client', 'First'), msg('m2', 'staff', 'First reply'), secondClient],
        }),
      ).toEqual({ kind: 'reply_needed', latestClient: secondClient });
    });
  });

  describe('edge cases', () => {
    it('ignores trailing system notices after staff, ai, or client messages', () => {
      const staffMsg = msg('m2', 'staff', 'Sent');
      expect(
        inboxSuggestionsOf({
          conversationState: 'staff_handling',
          messages: [msg('m1', 'client', 'Hi'), staffMsg, msg('m3', 'system', 'Notice')],
        }),
      ).toEqual({ kind: 'awaiting_client', lastStaffMessage: staffMsg });
    });
  });

  describe('error cases', () => {
    it('returns empty safely when messages is empty', () => {
      expect(inboxSuggestionsOf({ conversationState: 'waiting_for_staff', messages: [] })).toEqual({
        kind: 'empty',
      });
    });
  });
});
