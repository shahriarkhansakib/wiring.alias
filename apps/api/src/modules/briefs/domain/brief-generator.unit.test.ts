import { buildEmptyClientFacts } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import {
  findMissingRequiredBriefFacts,
  generateDeterministicBriefV1,
  generateDeterministicBriefV2,
  MissingRequiredBriefFactsError,
} from './brief-generator.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';

describe('deterministic brief generator', () => {
  describe('happy paths', () => {
    it('populates all fields from ClientFacts and KnowledgeFacts and falls back to organisationName', () => {
      const facts = {
        ...buildEmptyClientFacts(ORG_ID),
        productName: 'Terracotta dinner sets',
        retailPrice: 'BDT 2,400',
        primaryObjective: 'Increase online WhatsApp orders before Eid',
        location: 'Chattogram, Sylhet',
        ageRange: '10 to 80',
        keyFeatures: ['Handcrafted clay', 'Oven safe'],
        totalBudget: 4_500_000,
        targetDuration: '3 weeks',
        brandVoice: 'Earthy and artisanal',
      };

      const output = generateDeterministicBriefV1({
        organisationName: 'Padma Pottery',
        clientFacts: facts,
        knowledgeFacts: [{ statement: 'Ships nationwide within 48 hours.' }],
      });

      expect(output).toEqual({
        businessName: 'Padma Pottery',
        offer: 'Terracotta dinner sets (BDT 2,400)',
        goal: 'Increase online WhatsApp orders before Eid',
        audienceAreas: ['Chattogram', 'Sylhet'],
        audienceAgeMin: 13,
        audienceAgeMax: 65,
        audienceInterests: ['Handcrafted clay', 'Oven safe'],
        budget: 4_500_000,
        durationDays: 21,
        keyMessage: 'Ships nationwide within 48 hours.',
        tone: 'Earthy and artisanal',
      });
    });
  });

  describe('edge cases', () => {
    it('uses neutral optional defaults without inventing any business, product, or place', () => {
      const facts = {
        ...buildEmptyClientFacts(ORG_ID),
        primaryOffer: 'Handwoven jamdani sarees',
        desiredResult: 'Generate qualified inbox inquiries',
        location: 'Rajshahi',
        totalBudget: 2_000_000,
        targetDuration: '2 weeks',
      };

      const output = generateDeterministicBriefV1({
        organisationName: 'Rajshahi Looms',
        clientFacts: facts,
        knowledgeFacts: [],
      });

      expect(output).toEqual({
        businessName: 'Rajshahi Looms',
        offer: 'Handwoven jamdani sarees',
        goal: 'Generate qualified inbox inquiries',
        audienceAreas: ['Rajshahi'],
        audienceAgeMin: 18,
        audienceAgeMax: 45,
        audienceInterests: [],
        budget: 2_000_000,
        durationDays: 14,
        keyMessage: 'Clear value proposition tailored to the client campaign.',
        tone: 'Clear and professional',
      });
      expect(JSON.stringify(output)).not.toMatch(/Kanchan|Bake House|Dhanmondi|cake/i);
    });

    it('accepts a budget of 0 and a duration written as "2 weeks"', () => {
      const facts = {
        ...buildEmptyClientFacts(ORG_ID),
        primaryOffer: 'Organic honey jars',
        primaryObjective: 'Collect pre-orders',
        location: 'Khulna',
        totalBudget: 0,
        targetDuration: '2 weeks',
      };

      const output = generateDeterministicBriefV1({
        organisationName: 'Sundarban Apiary',
        clientFacts: facts,
        knowledgeFacts: [],
      });

      expect(output.budget).toBe(0);
      expect(output.durationDays).toBe(14);
    });

    it('treats whitespace-only required facts as missing', () => {
      const facts = {
        ...buildEmptyClientFacts(ORG_ID),
        primaryOffer: '   \t  ',
        primaryObjective: '   ',
        location: ' \n ',
        totalBudget: 1_000_000,
        targetDuration: '   ',
      };

      expect(findMissingRequiredBriefFacts(facts).map((m) => m.key)).toEqual([
        'offer',
        'goal',
        'areas',
        'duration',
      ]);
    });
  });

  describe('error cases', () => {
    it('throws MissingRequiredBriefFactsError listing all five required facts when clientFacts is null', () => {
      expect(() =>
        generateDeterministicBriefV1({
          organisationName: 'Some Org',
          clientFacts: null,
          knowledgeFacts: [],
        }),
      ).toThrow(MissingRequiredBriefFactsError);

      expect(findMissingRequiredBriefFacts(null).map((m) => m.key)).toEqual([
        'offer',
        'goal',
        'areas',
        'budget',
        'duration',
      ]);
    });

    it('keeps client change feedback out of keyMessage and every public brief field in v2', () => {
      const facts = {
        ...buildEmptyClientFacts(ORG_ID),
        primaryOffer: 'Leather satchels',
        primaryObjective: 'Increase WhatsApp orders',
        location: 'Chattogram',
        totalBudget: 1_500_000,
        targetDuration: '14 days',
      };
      const v1 = generateDeterministicBriefV1({
        organisationName: 'Karnafuli Leather',
        clientFacts: facts,
        knowledgeFacts: [],
      });

      const secretNote = 'Highlight Eid gift packaging in internal staff review.';
      const v2 = generateDeterministicBriefV2({
        organisationName: 'Karnafuli Leather',
        clientFacts: facts,
        knowledgeFacts: [],
        previousBrief: v1,
        clientComment: secretNote,
      });

      expect(v2.businessName).toBe('Karnafuli Leather');
      expect(v2.keyMessage).toBe(v1.keyMessage);
      expect(JSON.stringify(v2)).not.toContain(secretNote);
      expect(JSON.stringify(v2)).not.toContain('Revised per feedback');
    });
  });
});
