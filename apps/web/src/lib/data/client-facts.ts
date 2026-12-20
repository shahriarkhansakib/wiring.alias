import {
  BdtAmountSchema,
  type ClientFacts,
  ClientFactsSchema,
  type DemoState,
  NonBlankTextSchema,
} from '@alias/contracts';
import {
  CLIENT_FACTS_SECTIONS,
  type ClientFactFieldKey,
  type ClientFactsCount,
  type ClientFactsSectionDef,
  type ClientFactsSectionId,
  type ClientFactUpdateInput,
  type CoreRequirementId,
  type CoreRequirementsSummary,
  coreRequirementsOf,
  countClientFacts,
  INBOX_BRIEF_SECTIONS,
  type InboxBriefField,
  type InboxBriefFieldKey,
  type InboxBriefFieldKind,
  type InboxBriefSection,
  type InboxBriefSectionDef,
  type InboxBriefSectionId,
  type InboxBriefSummary,
  inboxBriefFieldKind,
  inboxBriefOf,
  isClientFactProvided,
  LIST_FACT_FIELDS,
  type ListFactFieldKey,
  type MoneyFactFieldKey,
  TEXT_FACT_FIELDS,
  type TextFactFieldKey,
} from '@/lib/client-facts-helpers';
import { requireOrganisationAccess, requireStaff } from './access';
import { DemoError } from './errors';
import { copy } from './records';
import * as store from './store';

export type {
  ClientFactFieldKey,
  ClientFactsCount,
  ClientFactsSectionDef,
  ClientFactsSectionId,
  ClientFactUpdateInput,
  CoreRequirementId,
  CoreRequirementsSummary,
  InboxBriefField,
  InboxBriefFieldKey,
  InboxBriefFieldKind,
  InboxBriefSection,
  InboxBriefSectionDef,
  InboxBriefSectionId,
  InboxBriefSummary,
  ListFactFieldKey,
  MoneyFactFieldKey,
  TextFactFieldKey,
};
export {
  CLIENT_FACTS_SECTIONS,
  coreRequirementsOf,
  countClientFacts,
  INBOX_BRIEF_SECTIONS,
  inboxBriefFieldKind,
  inboxBriefOf,
  isClientFactProvided,
  LIST_FACT_FIELDS,
  TEXT_FACT_FIELDS,
};

/** The organisation's ClientFacts record, or `null` when none exists. */
export function clientFactsOf(state: DemoState, organisationId: string): ClientFacts | null {
  return state.clientFacts.find((item) => item.organisationId === organisationId) ?? null;
}

const TEXT_FIELD_SET = new Set<string>(TEXT_FACT_FIELDS);
const LIST_FIELD_SET = new Set<string>(LIST_FACT_FIELDS);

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
