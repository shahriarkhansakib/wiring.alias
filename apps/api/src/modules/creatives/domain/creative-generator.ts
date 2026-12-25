import {
  type CallToAction,
  CREATIVE_ALT_MAX_LENGTH,
  CREATIVE_HEADLINE_MAX_LENGTH,
  CREATIVE_TEXT_MAX_LENGTH,
  type CreativePlacement,
} from '@alias/contracts';
import { isInternalCopy } from '../../../shared/public-copy.js';
import type { CreativeTemplate } from './types.js';

export const CREATIVE_PLACEHOLDER_IMAGE_SRC = '/demo/creative-placeholder.svg';
export const CREATIVE_PLACEHOLDER_IMAGE_ALT =
  'Neutral placeholder image showing where the ad creative image will appear.';

const REVISED_FEEDBACK_SUFFIX_PATTERN = /\s*—\s*Revised per feedback:[\s\S]*$/i;

export interface DeterministicCreativeBriefInput {
  businessName: string;
  offer: string;
  goal: string;
  keyMessage: string;
  tone: string;
  audienceAreas: readonly string[];
}

export interface RegenerateCreativeInput {
  brief: DeterministicCreativeBriefInput;
  placement: CreativePlacement;
  currentVariantIndex: number;
  currentImageSrc: string;
  currentImageAlt: string;
  feedback?: string;
}

export interface RegeneratedCreativeResult {
  creative: CreativeTemplate;
  variantIndex: number;
}

function nonBlank(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Removes the internal `" — Revised per feedback: ..."` suffix appended by `brief-generator.ts`
 * so internal revision notes never leak into public ad copy.
 */
export function stripRevisedFeedbackSuffix(text: string): string {
  return text.replace(REVISED_FEEDBACK_SUFFIX_PATTERN, '').trim();
}

/** Surrogate-pair-safe truncation matching `plan-generator.ts`. */
export function truncateCreativeText(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  let end = maxLength - 1;
  const code = trimmed.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) {
    end -= 1;
  }
  return `${trimmed.slice(0, end).trimEnd()}…`;
}

function uniqueAreas(areas: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const area of areas) {
    const clean = nonBlank(area);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result.slice(0, 3);
}

function ensureSentence(text: string): string {
  const cleaned = text.trim();
  if (cleaned.length === 0) return '';
  if (/[!?…]$/.test(cleaned)) return cleaned;
  const withoutDots = cleaned.replace(/\.+$/, '');
  return withoutDots.length > 0 ? `${withoutDots}.` : '';
}

function ctaForGoal(goal: string | null, fallback: CallToAction): CallToAction {
  if (!goal) return fallback;
  const lower = goal.toLowerCase();
  if (/\b(orders?|buy(ing)?|book(ings?|s)?|sales?|purchases?|shop(ping)?)\b/.test(lower)) {
    return 'order_now';
  }
  if (/\b(messages?|dm(s)?|chat(s|ting)?|inbox|whatsapp|leads?|inquir(y|ies))\b/.test(lower)) {
    return 'send_message';
  }
  if (
    /\b(learn(ing)?|visit(s|ing|ors?)?|aware(ness)?|read(s|ing)?|traffic|explore)\b/.test(lower)
  ) {
    return 'learn_more';
  }
  return fallback;
}

function isPlaceholderOrLegacyDemoImage(imageSrc: string): boolean {
  const trimmed = imageSrc.trim();
  return (
    trimmed.length === 0 ||
    trimmed === CREATIVE_PLACEHOLDER_IMAGE_SRC ||
    trimmed.startsWith('/demo/kanchan-')
  );
}

/**
 * The brief's key message when it may be printed next to the offer. Returns null for internal text
 * saved by older briefs, and when it only repeats the offer (the default for a client who gave no
 * selling point), so the ad does not say the same thing twice.
 */
function printableKeyMessage(rawKeyMessage: string, offer: string): string | null {
  const keyMessage = nonBlank(stripRevisedFeedbackSuffix(rawKeyMessage));
  if (!keyMessage || isInternalCopy(keyMessage)) return null;
  const comparable = (text: string) => text.replace(/\.+$/, '').toLowerCase();
  return comparable(keyMessage) === comparable(offer) ? null : keyMessage;
}

function normalizeBriefFields(input: DeterministicCreativeBriefInput) {
  const business = nonBlank(input.businessName) ?? 'Your business';
  const offer = nonBlank(input.offer) ?? 'this campaign offer';
  const offerPhrase = offer.replace(/\.+$/, '');
  const goal = nonBlank(input.goal);
  const keyMessage = printableKeyMessage(input.keyMessage, offer);
  const tone = nonBlank(input.tone);
  const areasList = uniqueAreas(input.audienceAreas);
  const areas = areasList.length > 0 ? areasList.join(', ') : null;

  return { business, offer: offerPhrase, goal, keyMessage, tone, areas };
}

function toneCallout(tone: string | null): string {
  if (!tone) return 'Message us today to learn more.';
  const lower = tone.toLowerCase();
  if (/(urgent|bold|direct|energetic|punchy)/.test(lower)) {
    return 'Act today — message us now.';
  }
  if (/(formal|professional|premium|luxury|calm)/.test(lower)) {
    return 'Send us a message for details.';
  }
  return 'Send us a message — we would love to help.';
}

function buildFeedVariants(
  input: DeterministicCreativeBriefInput,
): [CreativeTemplate, CreativeTemplate, CreativeTemplate] {
  const { business, offer, goal, keyMessage, tone, areas } = normalizeBriefFields(input);
  const locationLine = areas ? `Available in ${areas}.` : null;
  const callout = toneCallout(tone);
  const goalCta = ctaForGoal(goal, 'order_now');

  const primary0 = [
    ensureSentence(`${business}: ${offer}`),
    keyMessage ? ensureSentence(keyMessage) : null,
    locationLine,
    callout,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  const primary1 = [
    ensureSentence(`Discover ${offer} from ${business}`),
    locationLine,
    goalCta === 'send_message'
      ? 'Message us directly to get started.'
      : goalCta === 'order_now'
        ? 'Place your order today.'
        : 'Get the details today.',
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  const primary2 = [
    ensureSentence(keyMessage ? `${keyMessage} — ${business}` : `Explore ${business} today`),
    ensureSentence(`Featured offer: ${offer}`),
    locationLine,
    callout,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  return [
    {
      placement: 'feed',
      imageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
      primaryText: truncateCreativeText(primary0, CREATIVE_TEXT_MAX_LENGTH),
      headline: truncateCreativeText(`${business} — ${offer}`, CREATIVE_HEADLINE_MAX_LENGTH),
      callToAction: ctaForGoal(goal, 'send_message'),
      textAlign: 'left',
      scrim: false,
    },
    {
      placement: 'feed',
      imageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
      primaryText: truncateCreativeText(primary1, CREATIVE_TEXT_MAX_LENGTH),
      headline: truncateCreativeText(
        areas ? `${offer} in ${areas}` : `${offer}`,
        CREATIVE_HEADLINE_MAX_LENGTH,
      ),
      callToAction: goalCta,
      textAlign: 'left',
      scrim: false,
    },
    {
      placement: 'feed',
      imageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
      primaryText: truncateCreativeText(primary2, CREATIVE_TEXT_MAX_LENGTH),
      headline: truncateCreativeText(`Choose ${business}`, CREATIVE_HEADLINE_MAX_LENGTH),
      callToAction: 'learn_more',
      textAlign: 'left',
      scrim: false,
    },
  ];
}

function buildStoryVariants(
  input: DeterministicCreativeBriefInput,
): [CreativeTemplate, CreativeTemplate, CreativeTemplate] {
  const { business, offer, goal, keyMessage, tone, areas } = normalizeBriefFields(input);
  const locationLine = areas ? `Serving ${areas}.` : null;
  const callout = toneCallout(tone);
  const goalCta = ctaForGoal(goal, 'learn_more');

  const primary0 = [ensureSentence(`${business}: ${offer}`), locationLine, callout]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  const primary1 = [
    ensureSentence(keyMessage ?? offer),
    ensureSentence(`Message ${business} directly`),
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  const primary2 = [
    ensureSentence(`Don't miss ${offer}`),
    ensureSentence(`From ${business}${areas ? ` in ${areas}` : ''}`),
    callout,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  return [
    {
      placement: 'story',
      imageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
      primaryText: truncateCreativeText(primary0, CREATIVE_TEXT_MAX_LENGTH),
      headline: truncateCreativeText(`${business}: ${offer}`, CREATIVE_HEADLINE_MAX_LENGTH),
      callToAction: ctaForGoal(goal, 'send_message'),
      textAlign: 'left',
      scrim: false,
    },
    {
      placement: 'story',
      imageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
      primaryText: truncateCreativeText(primary1, CREATIVE_TEXT_MAX_LENGTH),
      headline: truncateCreativeText(`Message ${business}`, CREATIVE_HEADLINE_MAX_LENGTH),
      callToAction: goalCta,
      textAlign: 'left',
      scrim: false,
    },
    {
      placement: 'story',
      imageSrc: CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
      primaryText: truncateCreativeText(primary2, CREATIVE_TEXT_MAX_LENGTH),
      headline: truncateCreativeText(`${offer}`, CREATIVE_HEADLINE_MAX_LENGTH),
      callToAction: 'order_now',
      textAlign: 'left',
      scrim: false,
    },
  ];
}

function buildVariantsForPlacement(
  brief: DeterministicCreativeBriefInput,
  placement: CreativePlacement,
): [CreativeTemplate, CreativeTemplate, CreativeTemplate] {
  return placement === 'feed' ? buildFeedVariants(brief) : buildStoryVariants(brief);
}

/**
 * Deterministically builds 4 creative drafts (2 Feed, 2 Story) from an approved brief, using
 * a single neutral placeholder image and never referencing demo businesses.
 */
export function generateDeterministicCreatives(
  brief: DeterministicCreativeBriefInput,
): CreativeTemplate[] {
  const [feed0, feed1] = buildFeedVariants(brief);
  const [story0, story1] = buildStoryVariants(brief);
  return [feed0, feed1, story0, story1];
}

function pickNextVariantIndex(
  currentIndex: number,
  variantCount: number,
  feedback: string | undefined,
): number {
  if (variantCount <= 1) return 0;
  const normalizedCurrent = ((currentIndex % variantCount) + variantCount) % variantCount;
  const cleanFeedback = nonBlank(feedback);
  if (!cleanFeedback) {
    return (normalizedCurrent + 1) % variantCount;
  }
  const lower = cleanFeedback.toLowerCase();
  if (/(offer|price|discount|promo|order|book|buy)/.test(lower)) {
    const preferred = 1;
    return preferred === normalizedCurrent ? (preferred + 1) % variantCount : preferred;
  }
  if (/(short|concise|brand|story|trust|quality)/.test(lower)) {
    const preferred = 2;
    return preferred === normalizedCurrent ? (preferred + 1) % variantCount : preferred;
  }
  const step = 1 + (cleanFeedback.length % (variantCount - 1));
  return (normalizedCurrent + step) % variantCount;
}

/**
 * Regenerates a single creative using the approved brief.
 * - Optional `feedback` may select a different deterministic angle, but is never copied into ad text.
 * - Any image chosen by staff (`currentImageSrc !== CREATIVE_PLACEHOLDER_IMAGE_SRC`) is preserved.
 */
export function regenerateDeterministicCreative(
  input: RegenerateCreativeInput,
): RegeneratedCreativeResult {
  const variants = buildVariantsForPlacement(input.brief, input.placement);
  const nextIndex = pickNextVariantIndex(
    input.currentVariantIndex,
    variants.length,
    input.feedback,
  );
  const chosen = variants[nextIndex] ?? variants[0];
  const keepExistingImage = !isPlaceholderOrLegacyDemoImage(input.currentImageSrc);

  return {
    variantIndex: nextIndex,
    creative: {
      ...chosen,
      imageSrc: keepExistingImage ? input.currentImageSrc : CREATIVE_PLACEHOLDER_IMAGE_SRC,
      imageAlt: keepExistingImage
        ? truncateCreativeText(input.currentImageAlt, CREATIVE_ALT_MAX_LENGTH)
        : truncateCreativeText(CREATIVE_PLACEHOLDER_IMAGE_ALT, CREATIVE_ALT_MAX_LENGTH),
    },
  };
}
