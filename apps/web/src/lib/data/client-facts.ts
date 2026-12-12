import type { ClientFacts, DemoState } from '@alias/contracts';
import { requireOrganisationAccess } from './access';
import { copy } from './records';
import * as store from './store';

/**
 * Structured client intake facts captured from conversation (one record per client organisation,
 * independent of `Brief` and `ClientOrganisation`).
 */

export type ClientFactFieldKey = keyof Omit<ClientFacts, 'organisationId'>;

export type ClientFactsSectionId =
  | 'businessProfile'
  | 'productOffering'
  | 'campaignObjectives'
  | 'clientStatedAudience'
  | 'budgetAllocation'
  | 'executionTimeline'
  | 'brandIdentity'
  | 'marketingPreferences';

export type ClientFactsSectionDef = {
  id: ClientFactsSectionId;
  fields: readonly ClientFactFieldKey[];
};

export const CLIENT_FACTS_SECTIONS: readonly ClientFactsSectionDef[] = [
  {
    id: 'businessProfile',
    fields: ['companyName', 'industry', 'website', 'businessDescription', 'businessLocation'],
  },
  {
    id: 'productOffering',
    fields: [
      'productName',
      'category',
      'retailPrice',
      'description',
      'uniqueSellingProposition',
      'primaryOffer',
      'secondaryOffer',
      'keyFeatures',
      'mainBenefits',
    ],
  },
  {
    id: 'campaignObjectives',
    fields: [
      'primaryObjective',
      'desiredResult',
      'secondaryObjectives',
      'keyPerformanceIndicators',
    ],
  },
  {
    id: 'clientStatedAudience',
    fields: [
      'ageRange',
      'gender',
      'location',
      'audienceDescription',
      'demographics',
      'customerPainPoints',
    ],
  },
  {
    id: 'budgetAllocation',
    fields: ['totalBudget', 'currency', 'budgetType', 'flexibility'],
  },
  {
    id: 'executionTimeline',
    fields: ['targetDuration', 'launchReadiness', 'expectedLaunchDate', 'importantDeadlines'],
  },
  {
    id: 'brandIdentity',
    fields: [
      'brandVoice',
      'brandPersonality',
      'brandPositioning',
      'brandGuidelines',
      'brandColors',
      'visualStyle',
    ],
  },
  {
    id: 'marketingPreferences',
    fields: [
      'preferredPlatforms',
      'competitorNames',
      'contentTypes',
      'previousExperience',
      'otherClientPreferences',
      'courierPartner',
      'responseTime',
    ],
  },
];

export type ClientFactsSectionCount = {
  provided: number;
  total: number;
};

export type ClientFactsCount = {
  provided: number;
  missing: number;
  total: number;
  sections: Record<ClientFactsSectionId, ClientFactsSectionCount>;
};

/** Whether a single ClientFacts field value counts as provided. */
export function isClientFactProvided(value: ClientFacts[ClientFactFieldKey]): boolean {
  return Array.isArray(value) ? value.length > 0 : value !== null;
}

/** Counts overall and per-section provided/missing fields for a ClientFacts record. */
export function countClientFacts(facts: ClientFacts): ClientFactsCount {
  let provided = 0;
  let total = 0;
  const sections = {} as Record<ClientFactsSectionId, ClientFactsSectionCount>;

  for (const section of CLIENT_FACTS_SECTIONS) {
    let sectionProvided = 0;
    for (const field of section.fields) {
      if (isClientFactProvided(facts[field])) {
        sectionProvided += 1;
      }
    }
    const sectionTotal = section.fields.length;
    sections[section.id] = { provided: sectionProvided, total: sectionTotal };
    provided += sectionProvided;
    total += sectionTotal;
  }

  return {
    provided,
    missing: total - provided,
    total,
    sections,
  };
}

/** The organisation's ClientFacts record, or `null` when none exists. */
export function clientFactsOf(state: DemoState, organisationId: string): ClientFacts | null {
  return state.clientFacts.find((item) => item.organisationId === organisationId) ?? null;
}

export type InboxBriefSectionId =
  | 'businessInfo'
  | 'productService'
  | 'campaignStrategy'
  | 'targetAudience'
  | 'budget'
  | 'timeline'
  | 'brandIdentity'
  | 'campaignOffers'
  | 'operationsLogistics';

/** Exact 9 sections and 20 fields shown in the Inbox Campaign brief tab. */
export const INBOX_BRIEF_SECTIONS = [
  { id: 'businessInfo', fields: ['companyName', 'industry', 'website'] },
  { id: 'productService', fields: ['productName', 'category', 'retailPrice'] },
  { id: 'campaignStrategy', fields: ['primaryObjective', 'desiredResult'] },
  { id: 'targetAudience', fields: ['ageRange', 'location', 'audienceDescription'] },
  { id: 'budget', fields: ['totalBudget'] },
  { id: 'timeline', fields: ['targetDuration'] },
  { id: 'brandIdentity', fields: ['brandPersonality', 'brandColors', 'visualStyle'] },
  { id: 'campaignOffers', fields: ['primaryOffer', 'secondaryOffer'] },
  { id: 'operationsLogistics', fields: ['courierPartner', 'responseTime'] },
] as const satisfies readonly {
  id: InboxBriefSectionId;
  fields: readonly ClientFactFieldKey[];
}[];

export type InboxBriefFieldKey = (typeof INBOX_BRIEF_SECTIONS)[number]['fields'][number];

export type InboxBriefSectionDef = {
  id: InboxBriefSectionId;
  fields: readonly InboxBriefFieldKey[];
};

export type InboxBriefField = {
  key: InboxBriefFieldKey;
  value: ClientFacts[InboxBriefFieldKey];
  captured: boolean;
};

export type InboxBriefSection = {
  id: InboxBriefSectionId;
  fields: InboxBriefField[];
};

export type InboxBriefSummary = {
  provided: number;
  total: number;
  percent: number;
  sections: InboxBriefSection[];
};

export type CoreRequirementId =
  | 'companyName'
  | 'productService'
  | 'campaignObjective'
  | 'targetAudience'
  | 'marketingBudget'
  | 'timelineDuration';

export type CoreRequirementsSummary = {
  captured: number;
  total: number;
  missing: CoreRequirementId[];
};

/** Shapes a ClientFacts record into the 9 sections and 20 fields of the Inbox Campaign brief panel. */
export function inboxBriefOf(facts: ClientFacts): InboxBriefSummary {
  let provided = 0;
  let total = 0;

  const sections: InboxBriefSection[] = INBOX_BRIEF_SECTIONS.map((section) => {
    const fields: InboxBriefField[] = section.fields.map((key) => {
      const value = facts[key];
      const captured = isClientFactProvided(value);
      if (captured) provided += 1;
      total += 1;
      return { key, value, captured };
    });
    return { id: section.id, fields };
  });

  const percent = total > 0 ? Math.round((provided / total) * 100) : 0;
  return { provided, total, percent, sections };
}

/** Evaluates the 6 core campaign brief requirements for a ClientFacts record. */
export function coreRequirementsOf(facts: ClientFacts): CoreRequirementsSummary {
  const missing: CoreRequirementId[] = [];
  if (!isClientFactProvided(facts.companyName)) missing.push('companyName');
  if (!isClientFactProvided(facts.productName)) missing.push('productService');
  if (!isClientFactProvided(facts.primaryObjective)) missing.push('campaignObjective');
  if (
    !isClientFactProvided(facts.audienceDescription) &&
    !isClientFactProvided(facts.location) &&
    !isClientFactProvided(facts.ageRange)
  ) {
    missing.push('targetAudience');
  }
  if (facts.totalBudget === null) missing.push('marketingBudget');
  if (!isClientFactProvided(facts.targetDuration)) missing.push('timelineDuration');

  const total = 6;
  return {
    captured: total - missing.length,
    total,
    missing,
  };
}

/** The client facts for one organisation. Enforces D2 access. */
export async function getClientFacts(organisationId: string): Promise<ClientFacts | null> {
  const state = store.readState();
  requireOrganisationAccess(state, organisationId);
  const facts = clientFactsOf(state, organisationId);
  return facts ? copy(facts) : null;
}
