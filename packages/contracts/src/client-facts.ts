import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';
import { BdtAmountSchema } from './money.js';

/**
 * Structured intake facts captured from what the client told Alias in conversation.
 * One record per client organisation; independent of `Brief` and `ClientOrganisation`.
 */
export const ClientFactsSchema = z.object({
  organisationId: EntityIdSchema,

  // Business Profile (5)
  companyName: NonBlankTextSchema.nullable().describe('Client business name'),
  industry: NonBlankTextSchema.nullable().describe('Industry or product category'),
  website: NonBlankTextSchema.nullable().describe('Business website or page URL'),
  businessDescription: NonBlankTextSchema.nullable().describe('Overview of the business'),
  businessLocation: NonBlankTextSchema.nullable().describe('Where the business operates'),

  // Product & Offering (9)
  productName: NonBlankTextSchema.nullable().describe('Primary product or service name'),
  category: NonBlankTextSchema.nullable().describe('Product or service category'),
  retailPrice: NonBlankTextSchema.nullable().describe('Retail price stated by the client'),
  description: NonBlankTextSchema.nullable().describe('What is being offered'),
  uniqueSellingProposition: NonBlankTextSchema.nullable().describe('What sets the offer apart'),
  primaryOffer: NonBlankTextSchema.nullable().describe('Headline campaign promotion or offer'),
  secondaryOffer: NonBlankTextSchema.nullable().describe('Supporting campaign offer'),
  keyFeatures: z.array(NonBlankTextSchema).describe('Product or service features'),
  mainBenefits: z.array(NonBlankTextSchema).describe('Customer benefits'),

  // Campaign Objectives (4)
  primaryObjective: NonBlankTextSchema.nullable().describe('Main campaign goal'),
  desiredResult: NonBlankTextSchema.nullable().describe('Specific outcome the client wants'),
  secondaryObjectives: z.array(NonBlankTextSchema).describe('Additional campaign goals'),
  keyPerformanceIndicators: z.array(NonBlankTextSchema).describe('Metrics the client cares about'),

  // Client-Stated Audience (6)
  ageRange: NonBlankTextSchema.nullable().describe('Target age range stated by the client'),
  gender: NonBlankTextSchema.nullable().describe('Target gender focus'),
  location: NonBlankTextSchema.nullable().describe('Where ads should reach people'),
  audienceDescription: NonBlankTextSchema.nullable().describe('Who the ideal customer is'),
  demographics: NonBlankTextSchema.nullable().describe('Additional demographic details'),
  customerPainPoints: z.array(NonBlankTextSchema).describe('Problems the audience wants solved'),

  // Budget Allocation (4)
  totalBudget: BdtAmountSchema.nullable().describe('Total ad budget in poisha'),
  currency: NonBlankTextSchema.nullable().describe('Currency stated by the client'),
  budgetType: NonBlankTextSchema.nullable().describe('Budget structure such as total or daily'),
  flexibility: NonBlankTextSchema.nullable().describe('Whether the budget can flex'),

  // Execution Timeline (4)
  targetDuration: NonBlankTextSchema.nullable().describe('Planned campaign duration'),
  launchReadiness: NonBlankTextSchema.nullable().describe('How ready the client is to launch'),
  expectedLaunchDate: IsoDateTimeSchema.nullable().describe('Target launch date'),
  importantDeadlines: z.array(NonBlankTextSchema).describe('Key dates or deadlines'),

  // Brand Identity (6)
  brandVoice: NonBlankTextSchema.nullable().describe('Tone and voice of the brand'),
  brandPersonality: NonBlankTextSchema.nullable().describe('Brand character traits'),
  brandPositioning: NonBlankTextSchema.nullable().describe('Core positioning message'),
  brandGuidelines: NonBlankTextSchema.nullable().describe('Visual or copy rules'),
  brandColors: z.array(NonBlankTextSchema).describe('Primary brand palette colours'),
  visualStyle: NonBlankTextSchema.nullable().describe('Creative direction and visual style'),

  // Marketing Preferences (7)
  preferredPlatforms: z.array(NonBlankTextSchema).describe('Channels the client prefers'),
  competitorNames: z.array(NonBlankTextSchema).describe('Named competitors'),
  contentTypes: z.array(NonBlankTextSchema).describe('Preferred ad formats or content types'),
  previousExperience: NonBlankTextSchema.nullable().describe('Past marketing experience'),
  otherClientPreferences: NonBlankTextSchema.nullable().describe('Other stated preferences'),
  courierPartner: NonBlankTextSchema.nullable().describe('Delivery or courier partner'),
  responseTime: NonBlankTextSchema.nullable().describe('Typical team reply window for leads'),
});
export type ClientFacts = z.infer<typeof ClientFactsSchema>;
