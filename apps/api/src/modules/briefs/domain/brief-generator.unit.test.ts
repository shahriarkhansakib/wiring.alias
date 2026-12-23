import { buildEmptyClientFacts } from '@alias/contracts';
import { describe, expect, it } from 'vitest';
import { generateDeterministicBriefV1, generateDeterministicBriefV2 } from './brief-generator.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';

describe('deterministic brief generator', () => {
  it('produces approved deterministic defaults for a blank campaign', () => {
    const first = generateDeterministicBriefV1({
      organisationName: null,
      clientFacts: null,
      knowledgeFacts: [],
    });
    const second = generateDeterministicBriefV1({
      organisationName: null,
      clientFacts: null,
      knowledgeFacts: [],
    });

    expect(first).toEqual(second);
    expect(first).toEqual({
      businessName: 'Kanchan Bake House',
      offer: 'Custom cakes for birthdays and celebrations, from ৳1,500',
      goal: 'More orders through Facebook and Instagram messages',
      audienceAreas: ['Dhanmondi', 'Mohammadpur', 'Lalmatia'],
      audienceAgeMin: 22,
      audienceAgeMax: 45,
      audienceInterests: ['Birthday parties', 'Desserts and baking', 'Food delivery'],
      budget: 3_000_000,
      durationDays: 14,
      keyMessage: 'Custom cakes, baked at home and delivered to your door',
      tone: 'Warm and friendly',
    });
  });

  it('populates fields from ClientFacts and KnowledgeFacts and clamps bounds safely', () => {
    const facts = {
      ...buildEmptyClientFacts(ORG_ID),
      companyName: 'Padma Pottery',
      productName: 'Terracotta dinner sets',
      retailPrice: 'BDT 2,400',
      primaryObjective: 'Increase online WhatsApp orders before Eid',
      location: 'Dhaka, Chattogram, Sylhet',
      ageRange: '10 to 80',
      keyFeatures: ['Handcrafted clay', 'Oven safe'],
      totalBudget: 4_500_000,
      targetDuration: '3 weeks',
      brandVoice: 'Earthy and artisanal',
    };

    const output = generateDeterministicBriefV1({
      organisationName: 'Ignored Org Name When Company Fact Set',
      clientFacts: facts,
      knowledgeFacts: [{ statement: 'Ships nationwide within 48 hours.' }],
    });

    expect(output).toEqual({
      businessName: 'Padma Pottery',
      offer: 'Terracotta dinner sets (BDT 2,400)',
      goal: 'Increase online WhatsApp orders before Eid',
      audienceAreas: ['Dhaka', 'Chattogram', 'Sylhet'],
      audienceAgeMin: 13,
      audienceAgeMax: 65,
      audienceInterests: ['Handcrafted clay', 'Oven safe'],
      budget: 4_500_000,
      durationDays: 21,
      keyMessage: 'Ships nationwide within 48 hours.',
      tone: 'Earthy and artisanal',
    });
  });

  it('generates an immutable v2 revision reflecting updated facts and client change feedback', () => {
    const v1 = generateDeterministicBriefV1({
      organisationName: 'Kanchan Bake House',
      clientFacts: null,
      knowledgeFacts: [],
    });

    const v2 = generateDeterministicBriefV2({
      organisationName: 'Kanchan Bake House',
      clientFacts: null,
      knowledgeFacts: [],
      previousBrief: v1,
      clientComment: 'Highlight Eid cookie boxes in the key message.',
    });

    expect(v2.businessName).toBe('Kanchan Bake House');
    expect(v2.keyMessage).toContain('Custom cakes, baked at home and delivered to your door');
    expect(v2.keyMessage).toContain('Highlight Eid cookie boxes in the key message.');
  });
});
