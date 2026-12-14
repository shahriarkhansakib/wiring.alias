import type { ClientFacts } from '@alias/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyClientFacts } from '@/mocks/organisations';
import { briefV1 } from '@/mocks/scripted-outputs';
import { buildCheckpoint } from './checkpoints';
import {
  applyUpdateClientFact,
  type ClientFactUpdateInput,
  clientFactsOf,
  coreRequirementsOf,
  countClientFacts,
  getClientFacts,
  inboxBriefFieldKind,
  inboxBriefOf,
  updateClientFact,
} from './client-facts';
import { signIn } from './session';
import * as store from './store';
import { FARZANA, NUSRAT, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.restoreAllMocks();
});

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';
const PADMA = 'org-padma-pottery';
const SREEMANGAL = 'org-sreemangal-leaf';
const KARNAFULI = 'org-karnafuli-leather';
const BANANI = 'org-banani-botanicals';
const UTTARA = 'org-uttara-fitwear';
const GAZIPUR = 'org-gazipur-nursery';

const allFilledFacts: ClientFacts = {
  organisationId: SHAPLA,
  companyName: 'Shapla Weaves',
  industry: 'Handloom sarees',
  website: 'https://shaplaweaves.example',
  businessDescription: 'Artisan handloom studio',
  businessLocation: 'Sylhet',
  productName: 'Monipuri Cotton Saree',
  category: 'Apparel',
  retailPrice: '৳2,400',
  description: 'Handloom cotton sarees',
  uniqueSellingProposition: 'Direct from weavers',
  primaryOffer: 'Complimentary wooden gift box on orders over ৳3,500',
  secondaryOffer: 'Free Dhaka delivery',
  keyFeatures: ['100% cotton'],
  mainBenefits: ['Breathable'],
  primaryObjective: 'More message orders',
  desiredResult: '30 orders/week',
  secondaryObjectives: ['Grow page'],
  keyPerformanceIndicators: ['Cost per message'],
  ageRange: '25–55',
  gender: 'Women',
  location: 'Sylhet, Dhaka',
  audienceDescription: 'Urban shoppers',
  demographics: 'Middle income',
  customerPainPoints: ['Authenticity'],
  totalBudget: 4_000_000,
  currency: 'BDT',
  budgetType: 'Total',
  flexibility: '15%',
  targetDuration: '21 days',
  launchReadiness: 'Ready',
  expectedLaunchDate: '2026-05-15T00:00:00Z',
  importantDeadlines: ['Pohela Boishakh'],
  brandVoice: 'Calm',
  brandPersonality: 'Authentic',
  brandPositioning: 'Woven by hand',
  brandGuidelines: 'Daylight photos',
  brandColors: ['Crimson', 'Ivory'],
  visualStyle: 'Natural daylight portraits',
  preferredPlatforms: ['Facebook'],
  competitorNames: ['Deshal'],
  contentTypes: ['Carousel'],
  previousExperience: 'Eid boosts',
  otherClientPreferences: 'No loud stickers',
  courierPartner: 'Steadfast Courier',
  responseTime: 'Within 2 hours',
};

describe('getClientFacts & countClientFacts', () => {
  describe('happy paths', () => {
    it('at start, returns 17 provided / 28 missing for Shapla Weaves and 2 provided / 43 missing for Kanchan Bake House and Kanchan Catering', async () => {
      await startAt('start', NUSRAT);

      const shapla = await getClientFacts(SHAPLA);
      expect(shapla).not.toBeNull();
      if (!shapla) throw new Error('Expected Shapla client facts');
      const shaplaCounts = countClientFacts(shapla);
      expect(shaplaCounts).toMatchObject({ provided: 17, missing: 28, total: 45 });
      expect(shaplaCounts.sections.businessProfile).toEqual({ provided: 3, total: 5 });

      await signIn({ email: TANVIR });
      const bakeHouse = await getClientFacts(KANCHAN);
      expect(bakeHouse).not.toBeNull();
      if (!bakeHouse) throw new Error('Expected Kanchan Bake House client facts');
      expect(countClientFacts(bakeHouse)).toMatchObject({ provided: 2, missing: 43, total: 45 });

      const catering = await getClientFacts(CATERING);
      expect(catering).not.toBeNull();
      if (!catering) throw new Error('Expected Kanchan Catering client facts');
      expect(catering.currency).toBeNull();
      expect(countClientFacts(catering)).toMatchObject({ provided: 2, missing: 43, total: 45 });

      const sreemangal = await getClientFacts(SREEMANGAL);
      expect(sreemangal).not.toBeNull();
      if (!sreemangal) throw new Error('Expected Sreemangal Leaf facts');
      expect(countClientFacts(sreemangal)).toMatchObject({ provided: 17, missing: 28, total: 45 });
      expect(inboxBriefOf(sreemangal)).toMatchObject({ provided: 12, total: 20, percent: 60 });
      expect(coreRequirementsOf(sreemangal)).toEqual({ captured: 6, total: 6, missing: [] });

      await signIn({ email: NUSRAT });
      const padma = await getClientFacts(PADMA);
      expect(padma).not.toBeNull();
      if (!padma) throw new Error('Expected Padma Pottery facts');
      expect(countClientFacts(padma)).toMatchObject({ provided: 7, missing: 38, total: 45 });
      expect(inboxBriefOf(padma)).toMatchObject({ provided: 6, total: 20, percent: 30 });
      expect(coreRequirementsOf(padma)).toEqual({
        captured: 4,
        total: 6,
        missing: ['marketingBudget', 'timelineDuration'],
      });

      const karnafuli = await getClientFacts(KARNAFULI);
      expect(karnafuli).not.toBeNull();
      if (!karnafuli) throw new Error('Expected Karnafuli Leatherworks facts');
      expect(countClientFacts(karnafuli)).toMatchObject({ provided: 17, missing: 28, total: 45 });
      expect(inboxBriefOf(karnafuli)).toMatchObject({ provided: 12, total: 20, percent: 60 });
      expect(coreRequirementsOf(karnafuli)).toEqual({ captured: 6, total: 6, missing: [] });

      for (const [orgId, expected45, expected20] of [
        [BANANI, 18, 12],
        [UTTARA, 19, 13],
        [GAZIPUR, 19, 13],
      ] as const) {
        const facts = await getClientFacts(orgId);
        expect(facts).not.toBeNull();
        if (!facts) throw new Error(`Expected ${orgId} facts`);
        expect(countClientFacts(facts)).toMatchObject({
          provided: expected45,
          missing: 45 - expected45,
          total: 45,
        });
        expect(inboxBriefOf(facts)).toMatchObject({ provided: expected20, total: 20 });
        expect(coreRequirementsOf(facts)).toEqual({ captured: 6, total: 6, missing: [] });
      }
    });

    it('at brief_in_staff_review and results_in, Kanchan Bake House has 13 provided / 32 missing matching briefV1', async () => {
      for (const checkpoint of ['brief_in_staff_review', 'results_in'] as const) {
        await startAt(checkpoint, TANVIR);
        const facts = await getClientFacts(KANCHAN);
        expect(facts).not.toBeNull();
        if (!facts) throw new Error('Expected Kanchan Bake House facts');
        expect(countClientFacts(facts)).toMatchObject({ provided: 13, missing: 32, total: 45 });
        expect(facts.description).toBe(briefV1.offer);
        expect(facts.primaryObjective).toBe(briefV1.goal);
        expect(facts.totalBudget).toBe(briefV1.budget);
        expect(facts.brandVoice).toBe(briefV1.tone);
        expect(facts.brandPositioning).toBe(briefV1.keyMessage);
      }
    });
  });

  describe('edge cases', () => {
    it('countClientFacts returns 45/0 when all fields are filled and 0/45 when all are null or empty', () => {
      expect(countClientFacts(allFilledFacts)).toMatchObject({
        provided: 45,
        missing: 0,
        total: 45,
      });
      expect(countClientFacts(emptyClientFacts(SHAPLA))).toMatchObject({
        provided: 0,
        missing: 45,
        total: 45,
      });
    });

    it('at intake_in_progress, Kanchan Bake House remains at 2 provided / 43 missing', () => {
      const state = buildCheckpoint('intake_in_progress');
      const facts = clientFactsOf(state, KANCHAN);
      expect(facts).not.toBeNull();
      if (!facts) throw new Error('Expected Kanchan Bake House facts');
      expect(countClientFacts(facts)).toMatchObject({ provided: 2, missing: 43, total: 45 });
    });
  });

  describe('error cases', () => {
    it('propagates a store.readState failure and succeeds on retry', async () => {
      await startAt('start', NUSRAT);
      const realState = store.readState();
      const spy = vi
        .spyOn(store, 'readState')
        .mockImplementationOnce(() => {
          throw new Error('Demo store read failed');
        })
        .mockImplementationOnce(() => realState);

      await expect(getClientFacts(SHAPLA)).rejects.toThrow('Demo store read failed');
      const retried = await getClientFacts(SHAPLA);
      expect(retried?.companyName).toBe('Shapla Weaves');
      expect(spy).toHaveBeenCalledTimes(2);
    });

    it('throws forbidden for Tanvir on Shapla Weaves, Padma Pottery, and Karnafuli Leatherworks, not_found for unknown org, and not_signed_in when signed out', async () => {
      await startAt('start', TANVIR);
      for (const blocked of [SHAPLA, PADMA, KARNAFULI]) {
        await expect(getClientFacts(blocked)).rejects.toMatchObject({ code: 'forbidden' });
      }
      await expect(getClientFacts('org-unknown')).rejects.toMatchObject({ code: 'not_found' });

      await startAt('start', null);
      await expect(getClientFacts(SHAPLA)).rejects.toMatchObject({ code: 'not_signed_in' });
    });
  });
});

describe('inboxBriefOf & coreRequirementsOf', () => {
  describe('happy paths', () => {
    it('computes 20-field Inbox brief and 6 core requirements for Shapla Weaves at start (11/20, 55%, 6/6)', () => {
      const state = buildCheckpoint('start');
      const shapla = clientFactsOf(state, SHAPLA);
      expect(shapla).not.toBeNull();
      if (!shapla) throw new Error('Expected Shapla facts');

      const summary = inboxBriefOf(shapla);
      expect(summary).toMatchObject({ provided: 11, total: 20, percent: 55 });
      expect(summary.sections.map((section) => section.id)).toEqual([
        'businessInfo',
        'productService',
        'campaignStrategy',
        'targetAudience',
        'budget',
        'timeline',
        'brandIdentity',
        'campaignOffers',
        'operationsLogistics',
      ]);

      expect(coreRequirementsOf(shapla)).toEqual({
        captured: 6,
        total: 6,
        missing: [],
      });
    });

    it('computes 20-field Inbox brief and core requirements for Kanchan Bake House at start (1/20, 5%, 1/6) and results_in (7/20, 35%, 5/6)', () => {
      const startState = buildCheckpoint('start');
      const startBake = clientFactsOf(startState, KANCHAN);
      expect(startBake).not.toBeNull();
      if (!startBake) throw new Error('Expected Kanchan Bake House facts at start');
      expect(inboxBriefOf(startBake)).toMatchObject({ provided: 1, total: 20, percent: 5 });
      expect(coreRequirementsOf(startBake)).toEqual({
        captured: 1,
        total: 6,
        missing: [
          'productService',
          'campaignObjective',
          'targetAudience',
          'marketingBudget',
          'timelineDuration',
        ],
      });

      const resultsState = buildCheckpoint('results_in');
      const resultsBake = clientFactsOf(resultsState, KANCHAN);
      expect(resultsBake).not.toBeNull();
      if (!resultsBake) throw new Error('Expected Kanchan Bake House facts at results_in');
      expect(inboxBriefOf(resultsBake)).toMatchObject({ provided: 7, total: 20, percent: 35 });
      expect(coreRequirementsOf(resultsBake)).toEqual({
        captured: 5,
        total: 6,
        missing: ['productService'],
      });
    });

    it('computes 20-field Inbox brief and core requirements for Kanchan Catering across checkpoints (1/20, 5%, 1/6)', () => {
      for (const checkpoint of ['start', 'results_in'] as const) {
        const state = buildCheckpoint(checkpoint);
        const catering = clientFactsOf(state, CATERING);
        expect(catering).not.toBeNull();
        if (!catering) throw new Error('Expected Kanchan Catering facts');
        expect(inboxBriefOf(catering)).toMatchObject({ provided: 1, total: 20, percent: 5 });
        expect(coreRequirementsOf(catering)).toEqual({
          captured: 1,
          total: 6,
          missing: [
            'productService',
            'campaignObjective',
            'targetAudience',
            'marketingBudget',
            'timelineDuration',
          ],
        });
      }
    });
  });

  describe('edge cases', () => {
    it('returns 20/20 (100%) and 0/20 (0%) at the extremes and satisfies targetAudience with any one of ageRange, location, or audienceDescription', () => {
      expect(inboxBriefOf(allFilledFacts)).toMatchObject({ provided: 20, total: 20, percent: 100 });
      expect(coreRequirementsOf(allFilledFacts)).toEqual({ captured: 6, total: 6, missing: [] });

      expect(inboxBriefOf(emptyClientFacts(SHAPLA))).toMatchObject({
        provided: 0,
        total: 20,
        percent: 0,
      });
      expect(coreRequirementsOf(emptyClientFacts(SHAPLA))).toEqual({
        captured: 0,
        total: 6,
        missing: [
          'companyName',
          'productService',
          'campaignObjective',
          'targetAudience',
          'marketingBudget',
          'timelineDuration',
        ],
      });

      const onlyAudienceNotes = emptyClientFacts(SHAPLA, { audienceDescription: 'Office workers' });
      expect(coreRequirementsOf(onlyAudienceNotes).missing).not.toContain('targetAudience');
    });

    it('does not count Budget Status or Marketing Budget as captured when totalBudget is null even if budgetType is "unknown"', () => {
      const unknownBudgetType = emptyClientFacts(SHAPLA, { budgetType: 'unknown' });
      const brief = inboxBriefOf(unknownBudgetType);
      const budgetField = brief.sections.find((s) => s.id === 'budget')?.fields[0];
      expect(budgetField?.captured).toBe(false);
      expect(coreRequirementsOf(unknownBudgetType).missing).toContain('marketingBudget');
    });
  });

  describe('error cases', () => {
    it('returns null from clientFactsOf for an unknown organisation id', () => {
      const state = buildCheckpoint('start');
      expect(clientFactsOf(state, 'org-does-not-exist')).toBeNull();
    });
  });
});

describe('applyUpdateClientFact & updateClientFact', () => {
  describe('happy paths', () => {
    it('updates text, list, and money facts, recalculating 20-field and 6-core counts', async () => {
      await startAt('start', TANVIR);

      const afterWebsite = await updateClientFact({
        organisationId: CATERING,
        kind: 'text',
        field: 'website',
        value: 'https://kanchan.example',
      });
      expect(afterWebsite.website).toBe('https://kanchan.example');
      expect(inboxBriefOf(afterWebsite)).toMatchObject({ provided: 2, total: 20, percent: 10 });

      const afterColors = await updateClientFact({
        organisationId: CATERING,
        kind: 'list',
        field: 'brandColors',
        value: ['Crimson', 'Gold'],
      });
      expect(afterColors.brandColors).toEqual(['Crimson', 'Gold']);
      expect(inboxBriefOf(afterColors)).toMatchObject({ provided: 3, total: 20, percent: 15 });

      const afterBudget = await updateClientFact({
        organisationId: CATERING,
        kind: 'money',
        field: 'totalBudget',
        value: 2_500_000,
      });
      expect(afterBudget.totalBudget).toBe(2_500_000);
      expect(inboxBriefOf(afterBudget)).toMatchObject({ provided: 4, total: 20, percent: 20 });
      expect(coreRequirementsOf(afterBudget).captured).toBe(2);

      const readBack = await getClientFacts(CATERING);
      expect(readBack).toEqual(afterBudget);
    });

    it('never advances state.clock and never modifies state.messages', async () => {
      await startAt('start', TANVIR);
      const beforeState = store.readState();
      const beforeClock = beforeState.clock;
      const beforeMessages = structuredClone(beforeState.messages);

      const pureNext = applyUpdateClientFact(beforeState, {
        organisationId: CATERING,
        kind: 'text',
        field: 'website',
        value: 'https://kanchan.example',
      });
      expect(pureNext.clock).toBe(beforeClock);
      expect(pureNext.messages).toEqual(beforeMessages);

      await updateClientFact({
        organisationId: CATERING,
        kind: 'text',
        field: 'website',
        value: 'https://kanchan.example',
      });
      await updateClientFact({
        organisationId: CATERING,
        kind: 'list',
        field: 'brandColors',
        value: ['Ivory'],
      });
      await updateClientFact({
        organisationId: CATERING,
        kind: 'money',
        field: 'totalBudget',
        value: 1_000_000,
      });

      const afterState = store.readState();
      expect(afterState.clock).toBe(beforeClock);
      expect(afterState.messages).toEqual(beforeMessages);
    });

    it('allows operator Tanvir on Kanchan Bake House and admin Nusrat on Shapla Weaves', async () => {
      await startAt('brief_in_staff_review', TANVIR);
      const bakeUpdated = await updateClientFact({
        organisationId: KANCHAN,
        kind: 'text',
        field: 'productName',
        value: 'Custom birthday cakes and Eid cookie boxes',
      });
      expect(bakeUpdated.productName).toBe('Custom birthday cakes and Eid cookie boxes');
      expect(coreRequirementsOf(bakeUpdated)).toEqual({ captured: 6, total: 6, missing: [] });

      await signIn({ email: NUSRAT });
      const shaplaUpdated = await updateClientFact({
        organisationId: SHAPLA,
        kind: 'text',
        field: 'website',
        value: 'https://shaplaweaves.example',
      });
      expect(shaplaUpdated.website).toBe('https://shaplaweaves.example');
    });
  });

  describe('edge cases', () => {
    it('trims whitespace on text and list values and succeeds in any conversation takeover state', async () => {
      expect(inboxBriefFieldKind('website')).toBe('text');
      expect(inboxBriefFieldKind('brandColors')).toBe('list');
      expect(inboxBriefFieldKind('totalBudget')).toBe('money');

      // intake_in_progress: Kanchan Bake House has conversation in ai_handling; Catering is waiting_for_staff.
      await startAt('intake_in_progress', TANVIR);
      const updated = await updateClientFact({
        organisationId: KANCHAN,
        kind: 'list',
        field: 'brandColors',
        value: ['  Cream  ', ' Cocoa '],
      });
      expect(updated.brandColors).toEqual(['Cream', 'Cocoa']);

      const trimmedText = await updateClientFact({
        organisationId: CATERING,
        kind: 'text',
        field: 'responseTime',
        value: '   Within 1 hour   ',
      });
      expect(trimmedText.responseTime).toBe('Within 1 hour');
    });

    it('accepts zero poisha for totalBudget', async () => {
      await startAt('start', TANVIR);
      const updated = await updateClientFact({
        organisationId: CATERING,
        kind: 'money',
        field: 'totalBudget',
        value: 0,
      });
      expect(updated.totalBudget).toBe(0);
    });
  });

  describe('error cases', () => {
    it('rejects blank text, empty or blank-only lists, invalid money, and kind/field mismatches with invalid_input', async () => {
      await startAt('start', TANVIR);

      await expect(
        updateClientFact({
          organisationId: CATERING,
          kind: 'text',
          field: 'website',
          value: '   ',
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });

      await expect(
        updateClientFact({
          organisationId: CATERING,
          kind: 'list',
          field: 'brandColors',
          value: [],
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });

      await expect(
        updateClientFact({
          organisationId: CATERING,
          kind: 'list',
          field: 'brandColors',
          value: ['Crimson', '   '],
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });

      await expect(
        updateClientFact({
          organisationId: CATERING,
          kind: 'money',
          field: 'totalBudget',
          value: -100,
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });

      await expect(
        updateClientFact({
          organisationId: CATERING,
          kind: 'money',
          field: 'totalBudget',
          value: 12.5,
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });

      const mismatchedInput = {
        organisationId: CATERING,
        kind: 'text',
        field: 'totalBudget',
        value: '25000',
      } as unknown as ClientFactUpdateInput;
      await expect(updateClientFact(mismatchedInput)).rejects.toMatchObject({
        code: 'invalid_input',
      });
    });

    it('enforces signed-in, D2 access, and known organisation errors', async () => {
      await startAt('start', null);
      await expect(
        updateClientFact({
          organisationId: CATERING,
          kind: 'text',
          field: 'website',
          value: 'https://kanchan.example',
        }),
      ).rejects.toMatchObject({ code: 'not_signed_in' });

      await signIn({ email: FARZANA });
      await expect(
        updateClientFact({
          organisationId: KANCHAN,
          kind: 'text',
          field: 'website',
          value: 'https://kanchan.example',
        }),
      ).rejects.toMatchObject({ code: 'forbidden' });

      await signIn({ email: TANVIR });
      await expect(
        updateClientFact({
          organisationId: SHAPLA,
          kind: 'text',
          field: 'website',
          value: 'https://shapla.example',
        }),
      ).rejects.toMatchObject({ code: 'forbidden' });

      await expect(
        updateClientFact({
          organisationId: 'org-does-not-exist',
          kind: 'text',
          field: 'website',
          value: 'https://unknown.example',
        }),
      ).rejects.toMatchObject({ code: 'not_found' });
    });
  });
});
