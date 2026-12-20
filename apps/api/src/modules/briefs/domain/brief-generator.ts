import type { ClientFacts } from '@alias/contracts';

const DEFAULT_BRIEF_VALUES = {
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
} as const;

export const BRIEF_TEXT_MAX_LENGTH = 2000;

export interface DeterministicBriefInput {
  organisationName: string | null;
  clientFacts: ClientFacts | null;
  knowledgeFacts: readonly { statement: string }[];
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

export function generateDeterministicBriefV1(
  input: DeterministicBriefInput,
): DeterministicBriefOutput {
  const facts = input.clientFacts;
  const businessName = truncateText(
    nonBlank(facts?.companyName) ??
      nonBlank(input.organisationName) ??
      DEFAULT_BRIEF_VALUES.businessName,
  );
  const offer = truncateText(resolveOffer(facts) ?? DEFAULT_BRIEF_VALUES.offer);
  const goal = truncateText(
    nonBlank(facts?.primaryObjective) ??
      nonBlank(facts?.desiredResult) ??
      DEFAULT_BRIEF_VALUES.goal,
  );
  const audienceAreas = parseAudienceAreas(facts) ?? [...DEFAULT_BRIEF_VALUES.audienceAreas];
  const ageRange = parseAgeRange(facts?.ageRange) ?? {
    min: DEFAULT_BRIEF_VALUES.audienceAgeMin,
    max: DEFAULT_BRIEF_VALUES.audienceAgeMax,
  };
  const audienceInterests = resolveInterests(facts) ?? [...DEFAULT_BRIEF_VALUES.audienceInterests];
  const budget =
    facts?.totalBudget !== null && facts?.totalBudget !== undefined && facts.totalBudget >= 0
      ? Math.trunc(facts.totalBudget)
      : DEFAULT_BRIEF_VALUES.budget;
  const durationDays =
    parseDurationDays(facts?.targetDuration) ?? DEFAULT_BRIEF_VALUES.durationDays;

  const knowledgeHint = nonBlank(input.knowledgeFacts[0]?.statement);
  const keyMessage = truncateText(
    nonBlank(facts?.uniqueSellingProposition) ??
      nonBlank(facts?.brandPositioning) ??
      nonBlank(facts?.description) ??
      knowledgeHint ??
      DEFAULT_BRIEF_VALUES.keyMessage,
  );
  const tone = truncateText(
    nonBlank(facts?.brandVoice) ?? nonBlank(facts?.brandPersonality) ?? DEFAULT_BRIEF_VALUES.tone,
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

export function generateDeterministicBriefV2(
  input: DeterministicBriefV2Input,
): DeterministicBriefOutput {
  const facts = input.clientFacts;
  const previous = input.previousBrief;
  const trimmedComment = input.clientComment.trim();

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

  const baseMessage =
    nonBlank(facts?.uniqueSellingProposition) ??
    nonBlank(facts?.brandPositioning) ??
    previous.keyMessage;
  const keyMessage =
    trimmedComment.length > 0
      ? truncateText(`${baseMessage} — Revised per feedback: ${trimmedComment}`)
      : truncateText(baseMessage);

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
