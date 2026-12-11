import type { ClientFacts } from '@alias/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyClientFacts } from '@/mocks/organisations';
import { briefV1 } from '@/mocks/scripted-outputs';
import { buildCheckpoint } from './checkpoints';
import { clientFactsOf, countClientFacts, getClientFacts } from './client-facts';
import { signIn } from './session';
import * as store from './store';
import { NUSRAT, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.restoreAllMocks();
});

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';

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
  preferredPlatforms: ['Facebook'],
  competitorNames: ['Deshal'],
  contentTypes: ['Carousel'],
  previousExperience: 'Eid boosts',
  otherClientPreferences: 'No loud stickers',
};

describe('getClientFacts & countClientFacts', () => {
  describe('happy paths', () => {
    it('at start, returns 13 provided / 26 missing for Shapla Weaves and 2 provided / 37 missing for Kanchan Bake House and Kanchan Catering', async () => {
      await startAt('start', NUSRAT);

      const shapla = await getClientFacts(SHAPLA);
      expect(shapla).not.toBeNull();
      if (!shapla) throw new Error('Expected Shapla client facts');
      const shaplaCounts = countClientFacts(shapla);
      expect(shaplaCounts).toMatchObject({ provided: 13, missing: 26, total: 39 });
      expect(shaplaCounts.sections.businessProfile).toEqual({ provided: 3, total: 5 });

      await signIn({ email: TANVIR });
      const bakeHouse = await getClientFacts(KANCHAN);
      expect(bakeHouse).not.toBeNull();
      if (!bakeHouse) throw new Error('Expected Kanchan Bake House client facts');
      expect(countClientFacts(bakeHouse)).toMatchObject({ provided: 2, missing: 37, total: 39 });

      const catering = await getClientFacts(CATERING);
      expect(catering).not.toBeNull();
      if (!catering) throw new Error('Expected Kanchan Catering client facts');
      expect(catering.currency).toBeNull();
      expect(countClientFacts(catering)).toMatchObject({ provided: 2, missing: 37, total: 39 });
    });

    it('at brief_in_staff_review and results_in, Kanchan Bake House has 13 provided / 26 missing matching briefV1', async () => {
      for (const checkpoint of ['brief_in_staff_review', 'results_in'] as const) {
        await startAt(checkpoint, TANVIR);
        const facts = await getClientFacts(KANCHAN);
        expect(facts).not.toBeNull();
        if (!facts) throw new Error('Expected Kanchan Bake House facts');
        expect(countClientFacts(facts)).toMatchObject({ provided: 13, missing: 26, total: 39 });
        expect(facts.description).toBe(briefV1.offer);
        expect(facts.primaryObjective).toBe(briefV1.goal);
        expect(facts.totalBudget).toBe(briefV1.budget);
        expect(facts.brandVoice).toBe(briefV1.tone);
        expect(facts.brandPositioning).toBe(briefV1.keyMessage);
      }
    });
  });

  describe('edge cases', () => {
    it('countClientFacts returns 39/0 when all fields are filled and 0/39 when all are null or empty', () => {
      expect(countClientFacts(allFilledFacts)).toMatchObject({
        provided: 39,
        missing: 0,
        total: 39,
      });
      expect(countClientFacts(emptyClientFacts(SHAPLA))).toMatchObject({
        provided: 0,
        missing: 39,
        total: 39,
      });
    });

    it('at intake_in_progress, Kanchan Bake House remains at 2 provided / 37 missing', () => {
      const state = buildCheckpoint('intake_in_progress');
      const facts = clientFactsOf(state, KANCHAN);
      expect(facts).not.toBeNull();
      if (!facts) throw new Error('Expected Kanchan Bake House facts');
      expect(countClientFacts(facts)).toMatchObject({ provided: 2, missing: 37, total: 39 });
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

    it('throws forbidden for Tanvir on Shapla Weaves, not_found for unknown org, and not_signed_in when signed out', async () => {
      await startAt('start', TANVIR);
      await expect(getClientFacts(SHAPLA)).rejects.toMatchObject({ code: 'forbidden' });
      await expect(getClientFacts('org-unknown')).rejects.toMatchObject({ code: 'not_found' });

      await startAt('start', null);
      await expect(getClientFacts(SHAPLA)).rejects.toMatchObject({ code: 'not_signed_in' });
    });
  });
});
