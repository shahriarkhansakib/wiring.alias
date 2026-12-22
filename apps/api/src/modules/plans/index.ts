import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PlanRepositoryPort } from './domain/ports.js';
import { createDrizzlePlanRepository } from './infrastructure/plan-repository.js';

export {
  createPlansUseCases,
  type PlansUseCases,
  type PlansUseCasesDeps,
} from './application/use-cases.js';
export type { PlanRepositoryPort } from './domain/ports.js';
export {
  type ApprovePlanInput,
  type BudgetPlanRecord,
  CLIENT_VISIBLE_PLAN_STATUSES,
  type CreatePlanVersionInput,
  isClientVisiblePlanStatus,
  type PlanAllocationRecord,
  type PlanClientDecision,
  type PlannerQueueRowRecord,
  type PlanReadOptions,
  type PlanVisibility,
  type RecordPlanClientDecisionInput,
  type RecordPlanStaffApprovalInput,
  type RequestPlanChangesInput,
} from './domain/types.js';
export { createPlansRouter } from './http/routes.js';

export interface PlansInfrastructure {
  planRepository: PlanRepositoryPort;
}

export function createPlansInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): PlansInfrastructure {
  return {
    planRepository: createDrizzlePlanRepository(db),
  };
}
