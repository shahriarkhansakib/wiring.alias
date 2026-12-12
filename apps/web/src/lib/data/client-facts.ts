import {
  type BdtAmount,
  BdtAmountSchema,
  type ClientFacts,
  ClientFactsSchema,
  type DemoState,
  NonBlankTextSchema,
} from '@alias/contracts';
import { requireOrganisationAccess, requireStaff } from './access';
import { DemoError } from './errors';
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

/** All ClientFacts text fields accepted by `updateClientFact`. */
export const TEXT_FACT_FIELDS = [
  'companyName',
  'industry',
  'website',
  'businessDescription',
  'businessLocation',
  'productName',
  'category',
  'retailPrice',
  'description',
  'uniqueSellingProposition',
  'primaryOffer',
  'secondaryOffer',
  'primaryObjective',
  'desiredResult',
  'ageRange',
  'gender',
  'location',
  'audienceDescription',
  'demographics',
  'currency',
  'budgetType',
  'flexibility',
  'targetDuration',
  'launchReadiness',
  'brandVoice',
  'brandPersonality',
  'brandPositioning',
  'brandGuidelines',
  'visualStyle',
  'previousExperience',
  'otherClientPreferences',
  'courierPartner',
  'responseTime',
] as const;

/** All ClientFacts string-list fields accepted by `updateClientFact`. */
export const LIST_FACT_FIELDS = [
  'keyFeatures',
  'mainBenefits',
  'secondaryObjectives',
  'keyPerformanceIndicators',
  'customerPainPoints',
  'importantDeadlines',
  'brandColors',
  'preferredPlatforms',
  'competitorNames',
  'contentTypes',
] as const;

export type TextFactFieldKey = (typeof TEXT_FACT_FIELDS)[number];
export type ListFactFieldKey = (typeof LIST_FACT_FIELDS)[number];
export type MoneyFactFieldKey = 'totalBudget';
export type InboxBriefFieldKind = 'text' | 'list' | 'money';

export type ClientFactUpdateInput =
  | { organisationId: string; kind: 'text'; field: TextFactFieldKey; value: string }
  | { organisationId: string; kind: 'list'; field: ListFactFieldKey; value: string[] }
  | { organisationId: string; kind: 'money'; field: MoneyFactFieldKey; value: BdtAmount };

const TEXT_FIELD_SET = new Set<string>(TEXT_FACT_FIELDS);
const LIST_FIELD_SET = new Set<string>(LIST_FACT_FIELDS);

/** Maps an Inbox brief field key to its inline input kind (`text`, `list`, or `money`). */
export function inboxBriefFieldKind(field: InboxBriefFieldKey): InboxBriefFieldKind {
  if (field === 'totalBudget') return 'money';
  if (LIST_FIELD_SET.has(field)) return 'list';
  return 'text';
}

/**
 * Pure transition that updates one `ClientFacts` field without advancing `state.clock` or
 * modifying `state.messages`. Enforces staff + D2 access and validates via `ClientFactsSchema`.
 */
export function applyUpdateClientFact(state: DemoState, input: ClientFactUpdateInput): DemoState {
  requireStaff(state, input.organisationId);
  const index = state.clientFacts.findIndex((item) => item.organisationId === input.organisationId);
  if (index === -1) {
    throw new DemoError('not_found', `No client facts for "${input.organisationId}".`);
  }

  let nextValue: ClientFacts[ClientFactFieldKey];
  if (input.kind === 'text') {
    if (!TEXT_FIELD_SET.has(input.field)) {
      throw new DemoError('invalid_input', `Field "${input.field}" is not a text client fact.`);
    }
    const trimmed = typeof input.value === 'string' ? input.value.trim() : '';
    const parsed = NonBlankTextSchema.safeParse(trimmed);
    if (!parsed.success) {
      throw new DemoError('invalid_input', 'Text fact cannot be blank.');
    }
    nextValue = parsed.data;
  } else if (input.kind === 'list') {
    if (!LIST_FIELD_SET.has(input.field)) {
      throw new DemoError('invalid_input', `Field "${input.field}" is not a list client fact.`);
    }
    if (
      !Array.isArray(input.value) ||
      input.value.length === 0 ||
      input.value.some((entry) => typeof entry !== 'string' || entry.trim().length === 0)
    ) {
      throw new DemoError('invalid_input', 'List fact requires non-blank items.');
    }
    nextValue = input.value.map((entry) => entry.trim());
  } else if (input.kind === 'money') {
    if (input.field !== 'totalBudget') {
      throw new DemoError('invalid_input', 'Money fact only supports totalBudget.');
    }
    const parsed = BdtAmountSchema.safeParse(input.value);
    if (!parsed.success) {
      throw new DemoError('invalid_input', 'Money fact must be a non-negative integer in poisha.');
    }
    nextValue = parsed.data;
  } else {
    throw new DemoError('invalid_input', 'Unsupported client fact update kind.');
  }

  const current = state.clientFacts[index];
  const candidate = { ...current, [input.field]: nextValue };
  const validated = ClientFactsSchema.safeParse(candidate);
  if (!validated.success) {
    throw new DemoError(
      'invalid_input',
      validated.error.issues[0]?.message ?? 'Invalid client fact value.',
    );
  }

  const nextFacts = state.clientFacts.map((item, itemIndex) =>
    itemIndex === index ? validated.data : item,
  );
  return { ...state, clientFacts: nextFacts };
}

/**
 * Updates one field on an organisation's `ClientFacts` record without advancing the demo clock or
 * modifying chat messages. Enforces staff + D2 access.
 */
export async function updateClientFact(input: ClientFactUpdateInput): Promise<ClientFacts> {
  const nextState = store.commit((state) => applyUpdateClientFact(state, input));
  const updated = clientFactsOf(nextState, input.organisationId);
  if (!updated) {
    throw new DemoError('not_found', `No client facts for "${input.organisationId}".`);
  }
  return copy(updated);
}

/** The client facts for one organisation. Enforces D2 access. */
export async function getClientFacts(organisationId: string): Promise<ClientFacts | null> {
  const state = store.readState();
  requireOrganisationAccess(state, organisationId);
  const facts = clientFactsOf(state, organisationId);
  return facts ? copy(facts) : null;
}
