import type { ClientFacts } from '@alias/contracts';
import { isInternalCopy } from '../../../shared/public-copy.js';

export const BRIEF_TEXT_MAX_LENGTH = 2000;

export const REQUIRED_BRIEF_FACT_KEYS = ['offer', 'goal', 'areas', 'budget', 'duration'] as const;

export type RequiredBriefFactKey = (typeof REQUIRED_BRIEF_FACT_KEYS)[number];

export interface MissingRequiredFact {
  key: RequiredBriefFactKey;
  message: string;
}

export class MissingRequiredBriefFactsError extends Error {
  readonly missingFacts: MissingRequiredFact[];

  constructor(missingFacts: MissingRequiredFact[]) {
    super('Required client facts are missing before generating a brief.');
    this.name = 'MissingRequiredBriefFactsError';
    this.missingFacts = missingFacts;
  }
}

export interface DeterministicBriefInput {
  organisationName: string | null;
  clientFacts: ClientFacts | null;
}

export interface DeterministicBriefOutput {
  businessName: string;
  offer: string;
  goal: string;
  audienceAreas: string[];
  audienceAgeMin: number;
  audienceAgeMax: number;
  audienceInterests: string[];
  budget: number;
  durationDays: number;
  keyMessage: string;
  tone: string;
}

export interface DeterministicBriefV2Input extends DeterministicBriefInput {
  previousBrief: DeterministicBriefOutput;
  clientComment: string;
}

function nonBlank(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function truncateText(value: string, maxLength = BRIEF_TEXT_MAX_LENGTH): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

function uniqueNonBlank(values: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const clean = nonBlank(raw);
    if (!clean) {
      continue;
    }
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

function parseAudienceAreas(facts: ClientFacts | null): string[] | null {
  const rawLocation = nonBlank(facts?.location) ?? nonBlank(facts?.businessLocation);
  if (!rawLocation) {
    return null;
  }
  const parts = uniqueNonBlank(rawLocation.split(/[,;\n]+/)).slice(0, 10);
  return parts.length > 0 ? parts : null;
}

function clampAge(value: number): number {
  return Math.max(13, Math.min(65, Math.trunc(value)));
}

function parseAgeRange(
  ageRangeRaw: string | null | undefined,
): { min: number; max: number } | null {
  const clean = nonBlank(ageRangeRaw);
  if (!clean) {
    return null;
  }
  const matches = clean.match(/\d+/g);
  if (!matches || matches.length === 0) {
    return null;
  }
  const first = clampAge(Number.parseInt(matches[0] ?? '22', 10));
  if (matches.length === 1) {
    return { min: first, max: Math.max(first, 45) };
  }
  const second = clampAge(Number.parseInt(matches[1] ?? '45', 10));
  return first <= second ? { min: first, max: second } : { min: second, max: first };
}

function parseDurationDays(targetDurationRaw: string | null | undefined): number | null {
  const clean = nonBlank(targetDurationRaw);
  if (!clean) {
    return null;
  }
  const match = clean.match(/\d+/);
  if (!match) {
    return null;
  }
  const count = Number.parseInt(match[0], 10);
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }
  const lower = clean.toLowerCase();
  if (lower.includes('week')) {
    return count * 7;
  }
  if (lower.includes('month')) {
    return count * 30;
  }
  return count;
}

function resolveOffer(facts: ClientFacts | null): string | null {
  const primaryOffer = nonBlank(facts?.primaryOffer);
  if (primaryOffer) {
    return primaryOffer;
  }
  const productName = nonBlank(facts?.productName);
  const retailPrice = nonBlank(facts?.retailPrice);
  if (productName && retailPrice) {
    return `${productName} (${retailPrice})`;
  }
  if (productName) {
    return productName;
  }
  return nonBlank(facts?.description);
}

function resolveInterests(facts: ClientFacts | null): string[] | null {
  if (!facts) {
    return null;
  }
  const combined = uniqueNonBlank([
    ...facts.keyFeatures,
    ...facts.mainBenefits,
    ...facts.contentTypes,
    facts.category,
  ]).slice(0, 8);
  return combined.length > 0 ? combined : null;
}

const NEUTRAL_AGE_RANGE = { min: 18, max: 45 } as const;
const NEUTRAL_TONE = 'Clear and professional';

/**
 * The key message is printed in the client's ads, so it comes only from facts that describe the
 * offer to customers. Knowledge facts are never used: they also hold budgets, chat answers, staff
 * notes and our own records.
 */
function resolveKeyMessage(facts: ClientFacts | null): string | null {
  return (
    nonBlank(facts?.uniqueSellingProposition) ??
    nonBlank(facts?.brandPositioning) ??
    nonBlank(facts?.description)
  );
}

export function findMissingRequiredBriefFacts(facts: ClientFacts | null): MissingRequiredFact[] {
  const missing: MissingRequiredFact[] = [];

  if (resolveOffer(facts) === null) {
    missing.push({
      key: 'offer',
      message: 'Offer (product, service, or primary offer) is required.',
    });
  }
  if ((nonBlank(facts?.primaryObjective) ?? nonBlank(facts?.desiredResult)) === null) {
    missing.push({
      key: 'goal',
      message: 'Campaign goal (primary objective or desired result) is required.',
    });
  }
  if (parseAudienceAreas(facts) === null) {
    missing.push({
      key: 'areas',
      message: 'Target audience areas (location) are required.',
    });
  }
  if (
    !(
      typeof facts?.totalBudget === 'number' &&
      Number.isFinite(facts.totalBudget) &&
      facts.totalBudget >= 0
    )
  ) {
    missing.push({
      key: 'budget',
      message: 'Total campaign budget is required.',
    });
  }
  if (parseDurationDays(facts?.targetDuration) === null) {
    missing.push({
      key: 'duration',
      message: 'Target campaign duration (e.g. 14 days or 2 weeks) is required.',
    });
  }

  return missing;
}

export function generateDeterministicBriefV1(
  input: DeterministicBriefInput,
): DeterministicBriefOutput {
  const facts = input.clientFacts;
  const missing = findMissingRequiredBriefFacts(facts);
  if (missing.length > 0) {
    throw new MissingRequiredBriefFactsError(missing);
  }

  const offer = resolveOffer(facts);
  const goal = nonBlank(facts?.primaryObjective) ?? nonBlank(facts?.desiredResult);
  const audienceAreas = parseAudienceAreas(facts);
  const durationDays = parseDurationDays(facts?.targetDuration);
  if (!offer || !goal || !audienceAreas || durationDays === null || facts?.totalBudget == null) {
    throw new MissingRequiredBriefFactsError(findMissingRequiredBriefFacts(facts));
  }

  const businessName = truncateText(
    nonBlank(facts.companyName) ?? nonBlank(input.organisationName) ?? 'Client',
  );
  const ageRange = parseAgeRange(facts.ageRange) ?? { ...NEUTRAL_AGE_RANGE };
  const audienceInterests = resolveInterests(facts) ?? [];
  const budget = Math.trunc(facts.totalBudget);

  const keyMessage = truncateText(resolveKeyMessage(facts) ?? offer);
  const tone = truncateText(
    nonBlank(facts.brandVoice) ?? nonBlank(facts.brandPersonality) ?? NEUTRAL_TONE,
  );

  return {
    businessName,
    offer: truncateText(offer),
    goal: truncateText(goal),
    audienceAreas,
    audienceAgeMin: ageRange.min,
    audienceAgeMax: ageRange.max,
    audienceInterests,
    budget,
    durationDays,
    keyMessage,
    tone,
  };
}

export function generateDeterministicBriefV2(
  input: DeterministicBriefV2Input,
): DeterministicBriefOutput {
  const facts = input.clientFacts;
  const previous = input.previousBrief;

  const businessName = truncateText(
    nonBlank(facts?.companyName) ?? nonBlank(input.organisationName) ?? previous.businessName,
  );
  const offer = truncateText(resolveOffer(facts) ?? previous.offer);
  const goal = truncateText(
    nonBlank(facts?.primaryObjective) ?? nonBlank(facts?.desiredResult) ?? previous.goal,
  );
  const audienceAreas = parseAudienceAreas(facts) ?? [...previous.audienceAreas];
  const ageRange = parseAgeRange(facts?.ageRange) ?? {
    min: previous.audienceAgeMin,
    max: previous.audienceAgeMax,
  };
  const audienceInterests = resolveInterests(facts) ?? [...previous.audienceInterests];
  const budget =
    facts?.totalBudget !== null && facts?.totalBudget !== undefined && facts.totalBudget >= 0
      ? Math.trunc(facts.totalBudget)
      : previous.budget;
  const durationDays = parseDurationDays(facts?.targetDuration) ?? previous.durationDays;

  // The previous key message is only a stand-in for the old offer when it says the same.
  const previousKeyMessage =
    isInternalCopy(previous.keyMessage) || previous.keyMessage === previous.offer
      ? null
      : nonBlank(previous.keyMessage);
  const keyMessage = truncateText(resolveKeyMessage(facts) ?? previousKeyMessage ?? offer);

  const tone = truncateText(
    nonBlank(facts?.brandVoice) ?? nonBlank(facts?.brandPersonality) ?? previous.tone,
  );

  return {
    businessName,
    offer,
    goal,
    audienceAreas,
    audienceAgeMin: ageRange.min,
    audienceAgeMax: ageRange.max,
    audienceInterests,
    budget,
    durationDays,
    keyMessage,
    tone,
  };
}
