import { PLAN_MAX_AMOUNT_POISHA, PLAN_TEXT_MAX_LENGTH } from '@alias/contracts';
import { ValidationError } from '../../../shared/errors.js';
import type { PlanAllocationRecord } from './types.js';

export interface DeterministicPlanInput {
  businessName: string;
  offer: string;
  goal: string;
  audienceAreas: readonly string[];
  budget: number;
  durationDays: number;
}

export interface DeterministicPlanOutput {
  totalPoisha: number;
  durationDays: number;
  expectedMessagesLow: number;
  expectedMessagesHigh: number;
  allocations: PlanAllocationRecord[];
  researchPoints: string[];
  competitorNotes: string[];
  assumptions: string[];
}

export interface DeterministicPlanV2Input extends DeterministicPlanInput {
  clientComment: string;
}

function truncateLine(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= PLAN_TEXT_MAX_LENGTH) {
    return trimmed;
  }
  let end = PLAN_TEXT_MAX_LENGTH - 1;
  const code = trimmed.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) {
    end -= 1;
  }
  return `${trimmed.slice(0, end).trimEnd()}…`;
}

function normalizeRevisionComment(comment: string): string {
  return comment.trim().replace(/\s+/g, ' ');
}

/**
 * Deterministically builds a budget plan from an approved brief using the AG-4
 * 50% / 30% / 20% placement split (`facebook_feed` receives any rounding remainder)
 * and the `total / 20_000` to `total / 12_000` message-range ratio.
 */
export function generateDeterministicPlan(input: DeterministicPlanInput): DeterministicPlanOutput {
  if (
    !Number.isInteger(input.budget) ||
    input.budget < 0 ||
    input.budget > PLAN_MAX_AMOUNT_POISHA
  ) {
    throw new ValidationError(
      `Approved brief budget must be an integer between 0 and ${PLAN_MAX_AMOUNT_POISHA} poisha`,
    );
  }
  if (!Number.isInteger(input.durationDays) || input.durationDays <= 0) {
    throw new ValidationError('Approved brief duration must be a positive integer');
  }

  const totalPoisha = input.budget;
  const instagramAmount = Math.floor((totalPoisha * 30) / 100);
  const storiesAmount = Math.floor((totalPoisha * 20) / 100);
  const facebookAmount = totalPoisha - instagramAmount - storiesAmount;

  const expectedMessagesLow = Math.round(totalPoisha / 20_000);
  const expectedMessagesHigh = Math.max(expectedMessagesLow, Math.round(totalPoisha / 12_000));

  const business = input.businessName.trim() || 'Client';
  const areas = input.audienceAreas.map((area) => area.trim()).filter((area) => area.length > 0);
  if (areas.length === 0) {
    throw new ValidationError('Approved brief must include at least one audience area');
  }
  const areaList = areas.join(', ');
  const goalText = input.goal.trim();
  if (!goalText) {
    throw new ValidationError('Approved brief must include a campaign goal');
  }
  const offerText = input.offer.trim();
  if (!offerText) {
    throw new ValidationError('Approved brief must include an offer');
  }

  return {
    totalPoisha,
    durationDays: input.durationDays,
    expectedMessagesLow,
    expectedMessagesHigh,
    allocations: [
      { placement: 'facebook_feed', amount: facebookAmount },
      { placement: 'instagram_feed', amount: instagramAmount },
      { placement: 'stories', amount: storiesAmount },
    ],
    researchPoints: [
      truncateLine(`${business} demand peaks in evening hours across ${areaList}.`),
      truncateLine(`Message-first ads align best with: ${goalText}.`),
    ],
    competitorNotes: [
      truncateLine(
        `Competing pages in ${areaList} often omit transparent pricing on ${offerText}.`,
      ),
    ],
    assumptions: [
      truncateLine(`Delivery stays focused on ${areaList} for ${input.durationDays} days.`),
      'Orders are handled directly in Facebook and Instagram messages.',
    ],
  };
}

/**
 * Regenerates the next immutable budget plan version from the approved brief and appends a
 * deterministic revision note derived from the client's change-request comment (mirroring
 * `generateDeterministicBriefV2`, bounded to `PLAN_TEXT_MAX_LENGTH`).
 */
export function generateDeterministicPlanV2(
  input: DeterministicPlanV2Input,
): DeterministicPlanOutput {
  const base = generateDeterministicPlan(input);
  const cleanComment = normalizeRevisionComment(input.clientComment);
  if (cleanComment.length === 0) {
    return base;
  }

  const basePoint = base.researchPoints[base.researchPoints.length - 1] ?? '';
  const suffix = ` — Revised per feedback: ${cleanComment}`;
  const revisedPoint =
    basePoint.length > 0
      ? truncateLine(`${basePoint}${suffix}`)
      : truncateLine(`Revised per feedback: ${cleanComment}`);

  return {
    ...base,
    researchPoints: [...base.researchPoints.slice(0, -1), revisedPoint],
  };
}
