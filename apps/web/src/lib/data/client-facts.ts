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
    fields: ['brandVoice', 'brandPersonality', 'brandPositioning', 'brandGuidelines'],
  },
  {
    id: 'marketingPreferences',
    fields: [
      'preferredPlatforms',
      'competitorNames',
      'contentTypes',
      'previousExperience',
      'otherClientPreferences',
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

/** The client facts for one organisation. Enforces D2 access. */
export async function getClientFacts(organisationId: string): Promise<ClientFacts | null> {
  const state = store.readState();
  requireOrganisationAccess(state, organisationId);
  const facts = clientFactsOf(state, organisationId);
  return facts ? copy(facts) : null;
}
