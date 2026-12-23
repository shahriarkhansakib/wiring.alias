import type { RunStage } from '@alias/contracts';

/** Stages whose output approval or completion advances the campaign to the next workflow stage. */
export type ApprovableCampaignStage = 'brief' | 'plan' | 'creatives' | 'publishing' | 'live';

/**
 * Shared post-approval campaign stage map used across output modules (`briefs`, `plans`,
 * `creatives`, `publishing`) so stage advancement stays consistent without duplicating stage
 * transition literals.
 */
export const POST_APPROVAL_CAMPAIGN_STAGE: Readonly<Record<ApprovableCampaignStage, RunStage>> = {
  brief: 'plan',
  plan: 'creatives',
  creatives: 'publishing',
  publishing: 'live',
  live: 'results',
};
