import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyVisitorAnswer,
  buildIntakeKnowledgeStatements,
  buildIntakeTranscriptText,
  clearPublicIntake,
  createInitialPublicIntake,
  isValidIntakeEmail,
  loadPublicIntake,
  markIntakePendingSignup,
  PUBLIC_INTAKE_QUESTIONS,
  PUBLIC_INTAKE_STORAGE_KEY,
  persistPendingPublicIntake,
  savePublicIntake,
} from './public-intake';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const CAMP_ID = '01955e6a-0000-7000-8000-000000000020';
const CONV_ID = '01955e6a-0000-7000-8000-000000000030';
const NOW = new Date('2026-12-20T10:00:00.000Z');

function installMockWindowStorage() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const mockWindow = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
    addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(fn);
    },
    removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: () => true,
  };
  Object.defineProperty(globalThis, 'window', { value: mockWindow, configurable: true });
}

describe('public-intake browser state and authenticated persistence', () => {
  beforeEach(() => {
    installMockWindowStorage();
    clearPublicIntake();
  });

  it('progresses deterministically through the 4 scripted questions to brief_ready', () => {
    let state = createInitialPublicIntake(NOW);
    expect(state.status).toBe('asking');
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]?.quickReplies).toEqual(PUBLIC_INTAKE_QUESTIONS[0]?.quickReplies);

    // Ignores blank messages
    expect(applyVisitorAnswer(state, '   ')).toBe(state);

    state = applyVisitorAnswer(state, 'Custom cakes', NOW);
    expect(state.status).toBe('asking');
    state = applyVisitorAnswer(state, 'More orders through Facebook and Instagram messages', NOW);
    state = applyVisitorAnswer(state, 'Dhanmondi, Mohammadpur and Lalmatia', NOW);
    state = applyVisitorAnswer(state, '৳30,000 for 14 days', NOW);

    expect(state.status).toBe('brief_ready');
    expect(state.messages.at(-1)?.text).toContain('What email should I use');
    expect(buildIntakeTranscriptText(state)).toContain('Custom cakes');
    expect(buildIntakeKnowledgeStatements(state)).toEqual([
      'What they sell: Custom cakes',
      'Campaign goal: More orders through Facebook and Instagram messages',
      'Delivery areas: Dhanmondi, Mohammadpur and Lalmatia',
      'Budget and duration: ৳30,000 for 14 days',
    ]);
  });

  it('validates email addresses and persists intake across reload', () => {
    expect(isValidIntakeEmail('')).toBe(false);
    expect(isValidIntakeEmail('not-an-email')).toBe(false);
    expect(isValidIntakeEmail('  owner@example.com  ')).toBe(true);

    let state = createInitialPublicIntake(NOW);
    state = applyVisitorAnswer(state, 'Custom cakes', NOW);
    state = applyVisitorAnswer(state, 'More messages', NOW);
    state = applyVisitorAnswer(state, 'Dhaka', NOW);
    state = applyVisitorAnswer(state, '৳30,000 for 14 days', NOW);
    state = markIntakePendingSignup(state, '  owner@example.com  ');
    savePublicIntake(state);

    const reloaded = loadPublicIntake();
    expect(reloaded?.status).toBe('pending_signup');
    expect(reloaded?.email).toBe('owner@example.com');
    expect(window.localStorage.getItem(PUBLIC_INTAKE_STORAGE_KEY)).not.toBeNull();
  });

  it('persists transcript, initial campaign, and chat facts once and is idempotent on retry', async () => {
    let state = createInitialPublicIntake(NOW);
    state = applyVisitorAnswer(state, 'Custom cakes', NOW);
    state = applyVisitorAnswer(state, 'More orders', NOW);
    state = applyVisitorAnswer(state, 'Dhaka', NOW);
    state = applyVisitorAnswer(state, '৳30,000 for 14 days', NOW);
    state = markIntakePendingSignup(state, 'owner@example.com');
    savePublicIntake(state);

    const deps = {
      fetchCampaigns: vi.fn().mockResolvedValue([]),
      createCampaign: vi.fn().mockResolvedValue({ id: CAMP_ID }),
      fetchConversations: vi.fn().mockResolvedValue([]),
      startConversation: vi.fn().mockResolvedValue({ conversation: { id: CONV_ID }, messages: [] }),
      sendMessage: vi.fn().mockResolvedValue({}),
      createKnowledgeFact: vi.fn().mockResolvedValue({}),
    };

    // Deduplicates concurrent calls and persists cleanly
    const [r1, r2] = await Promise.all([
      persistPendingPublicIntake(ORG_ID, 'Kanchan Bake House', deps as never),
      persistPendingPublicIntake(ORG_ID, 'Kanchan Bake House', deps as never),
    ]);
    expect(r1).toBe(true);
    expect(r2).toBe(true);
    expect(deps.createCampaign).toHaveBeenCalledTimes(1);
    expect(deps.startConversation).toHaveBeenCalledTimes(1);
    expect(deps.sendMessage).toHaveBeenCalledTimes(1);
    expect(deps.createKnowledgeFact).toHaveBeenCalledTimes(4);
    expect(loadPublicIntake()).toBeNull();
  });
});
