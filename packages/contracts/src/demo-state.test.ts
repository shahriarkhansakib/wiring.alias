import { describe, expect, it } from 'vitest';
import { DEMO_STATE_SCHEMA_VERSION, DemoStateSchema } from './demo-state.js';

const emptyState = {
  schemaVersion: DEMO_STATE_SCHEMA_VERSION,
  clock: '2026-11-01T10:00:00+06:00',
  session: { personaId: null, selectedOrganisationId: null },
  personas: [],
  organisations: [],
  runs: [],
  conversations: [],
  messages: [],
  briefs: [],
  budgetPlans: [],
  creativeSets: [],
  campaigns: [],
  campaignMetrics: [],
  insights: [],
  knowledgeFacts: [],
  metaConnections: [],
  publishedPosts: [],
  clientFacts: [],
  conversationReads: [],
  postAnalytics: [],
};

const farzana = {
  id: 'persona-farzana',
  name: 'Farzana Akter',
  email: 'farzana@kanchanbakehouse.example',
  role: 'client',
  organisationIds: ['org-a'],
};

// The fixtures and every checkpoint are checked against this schema in apps/web
// (src/lib/data/checkpoints.test.ts); here we check the shape itself.
describe('DemoStateSchema', () => {
  describe('happy paths', () => {
    it('accepts a state with a signed-in persona and a selected organisation', () => {
      const signedIn = {
        ...emptyState,
        session: { personaId: 'persona-farzana', selectedOrganisationId: 'org-a' },
        personas: [farzana],
      };
      expect(DemoStateSchema.safeParse(signedIn).success).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('accepts a state with every collection empty and nobody signed in', () => {
      expect(DemoStateSchema.parse(emptyState)).toEqual(emptyState);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an old schema version', { ...emptyState, schemaVersion: 0 }],
      ['a missing collection', { ...emptyState, briefs: undefined }],
      ['a clock without an offset', { ...emptyState, clock: '2026-11-01T10:00:00' }],
      ['no session', { ...emptyState, session: undefined }],
      ['an invalid record inside a collection', { ...emptyState, runs: [{ id: 'run-1' }] }],
      ['a string instead of a state', 'not a state'],
    ])('rejects %s', (_label, value) => {
      expect(DemoStateSchema.safeParse(value).success).toBe(false);
    });
  });
});
