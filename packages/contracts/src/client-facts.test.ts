import { describe, expect, it } from 'vitest';
import { type ClientFacts, ClientFactsSchema } from './client-facts.js';

const fullFacts: ClientFacts = {
  organisationId: 'org-shapla-weaves',
  companyName: 'Shapla Weaves',
  industry: 'Handloom sarees and scarves',
  website: 'https://shaplaweaves.example',
  businessDescription: 'Artisan handloom studio in Sylhet.',
  businessLocation: 'Sylhet',
  productName: 'Monipuri Cotton Saree',
  category: 'Apparel',
  retailPrice: '৳2,400',
  description: 'Handloom cotton sarees and scarves, woven in Sylhet',
  uniqueSellingProposition: 'Direct from Sylhet weavers',
  primaryOffer: 'Complimentary wooden gift box on orders over ৳3,500',
  secondaryOffer: 'Free Dhaka delivery on orders above ৳5,000',
  keyFeatures: ['100% cotton', 'Hand-woven border'],
  mainBenefits: ['Breathable in summer', 'Long-lasting dye'],
  primaryObjective: 'More orders through Facebook and Instagram messages from Dhaka and Sylhet',
  desiredResult: '30 confirmed inbox orders per week',
  secondaryObjectives: ['Grow page followers'],
  keyPerformanceIndicators: ['Cost per message', 'Order conversion rate'],
  ageRange: '25–55',
  gender: 'Women',
  location: 'Sylhet, Dhaka',
  audienceDescription: 'Urban professionals buying festive gifts',
  demographics: 'Middle to upper-middle income',
  customerPainPoints: ['Hard to find authentic handloom online'],
  totalBudget: 4_000_000,
  currency: 'BDT',
  budgetType: 'Total campaign budget',
  flexibility: 'Flexible up to 15% for strong ROAS',
  targetDuration: '21 days',
  launchReadiness: 'Ready with product photos',
  expectedLaunchDate: '2026-05-15T00:00:00Z',
  importantDeadlines: ['Pohela Boishakh week'],
  brandVoice: 'Calm and proud of the craft',
  brandPersonality: 'Warm, rooted, authentic',
  brandPositioning: 'Sarees woven by hand, sent from Sylhet to your door',
  brandGuidelines: 'Use natural daylight photos only',
  brandColors: ['Crimson', 'Ivory'],
  visualStyle: 'Natural daylight editorial portraits',
  preferredPlatforms: ['Facebook', 'Instagram'],
  competitorNames: ['Deshal', 'Aarong'],
  contentTypes: ['Carousel', 'Short Reels'],
  previousExperience: 'Boosted posts during Eid',
  otherClientPreferences: 'Avoid loud discount stickers',
  courierPartner: 'Steadfast Courier',
  responseTime: 'Within 2 hours',
};

const mostlyMissingFacts: ClientFacts = {
  organisationId: 'org-kanchan-catering',
  companyName: 'Kanchan Catering',
  industry: null,
  website: null,
  businessDescription: null,
  businessLocation: 'Dhaka',
  productName: null,
  category: null,
  retailPrice: null,
  description: null,
  uniqueSellingProposition: null,
  primaryOffer: null,
  secondaryOffer: null,
  keyFeatures: [],
  mainBenefits: [],
  primaryObjective: null,
  desiredResult: null,
  secondaryObjectives: [],
  keyPerformanceIndicators: [],
  ageRange: null,
  gender: null,
  location: null,
  audienceDescription: null,
  demographics: null,
  customerPainPoints: [],
  totalBudget: null,
  currency: null,
  budgetType: null,
  flexibility: null,
  targetDuration: null,
  launchReadiness: null,
  expectedLaunchDate: null,
  importantDeadlines: [],
  brandVoice: null,
  brandPersonality: null,
  brandPositioning: null,
  brandGuidelines: null,
  brandColors: [],
  visualStyle: null,
  preferredPlatforms: [],
  competitorNames: [],
  contentTypes: [],
  previousExperience: null,
  otherClientPreferences: null,
  courierPartner: null,
  responseTime: null,
};

describe('ClientFactsSchema', () => {
  describe('happy paths', () => {
    it('validates a full 45-field record', () => {
      expect(ClientFactsSchema.parse(fullFacts)).toEqual(fullFacts);
    });

    it('validates a mostly-missing record with null scalars and empty lists', () => {
      expect(ClientFactsSchema.parse(mostlyMissingFacts)).toEqual(mostlyMissingFacts);
    });
  });

  describe('edge cases', () => {
    it('accepts zero totalBudget (non-negative poisha)', () => {
      const parsed = ClientFactsSchema.parse({ ...mostlyMissingFacts, totalBudget: 0 });
      expect(parsed.totalBudget).toBe(0);
    });

    it('accepts Unicode and Bangla text in provided fields', () => {
      const parsed = ClientFactsSchema.parse({
        ...mostlyMissingFacts,
        companyName: 'কাঞ্চন ক্যাটারিং',
        keyFeatures: ['হোম ডেলিভারি'],
      });
      expect(parsed.companyName).toBe('কাঞ্চন ক্যাটারিং');
    });
  });

  describe('error cases', () => {
    it('rejects negative totalBudget', () => {
      expect(() => ClientFactsSchema.parse({ ...mostlyMissingFacts, totalBudget: -100 })).toThrow();
    });

    it('rejects blank strings in provided scalar or list fields', () => {
      expect(() =>
        ClientFactsSchema.parse({ ...mostlyMissingFacts, companyName: '   ' }),
      ).toThrow();
      expect(() => ClientFactsSchema.parse({ ...mostlyMissingFacts, keyFeatures: [''] })).toThrow();
      expect(() =>
        ClientFactsSchema.parse({ ...mostlyMissingFacts, primaryOffer: '  ' }),
      ).toThrow();
      expect(() => ClientFactsSchema.parse({ ...mostlyMissingFacts, visualStyle: '' })).toThrow();
      expect(() =>
        ClientFactsSchema.parse({ ...mostlyMissingFacts, courierPartner: '   ' }),
      ).toThrow();
      expect(() =>
        ClientFactsSchema.parse({ ...mostlyMissingFacts, brandColors: ['  '] }),
      ).toThrow();
    });

    it('rejects missing organisationId or invalid expectedLaunchDate', () => {
      const { organisationId: _omit, ...withoutOrg } = mostlyMissingFacts;
      expect(() => ClientFactsSchema.parse(withoutOrg)).toThrow();
      expect(() =>
        ClientFactsSchema.parse({
          ...mostlyMissingFacts,
          expectedLaunchDate: '2026-05-15',
        }),
      ).toThrow();
    });
  });
});
