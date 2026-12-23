import type { RunStage } from '@alias/contracts';

/** Stages whose output client-approval advances the campaign to the next workflow stage. */
export type ApprovableCampaignStage = 'brief' | 'plan';

/**
 * Shared post-approval campaign stage map used across output modules (`briefs`, `plans`) so stage
 * advancement stays consistent without duplicating stage transition literals.
 */
export const POST_APPROVAL_CAMPAIGN_STAGE: Readonly<Record<ApprovableCampaignStage, RunStage>> = {
  brief: 'plan',
  plan: 'creatives',
};
