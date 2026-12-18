import { createHash } from 'node:crypto';
import {
  type ListOrganisationsResponse,
  MAX_ORGANISATIONS_PER_USER,
  type Organisation,
} from '@alias/contracts';
import {
  type AuditLogPort,
  AuditRejectedError,
  runWithRejectionAudit,
} from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
} from '../../../shared/errors.js';
import type { RateLimiterPort, RateLimitOptions } from '../../../shared/rate-limit.js';
import type { UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort } from '../../authz/index.js';
import type { OrganisationRepositoryPort } from '../domain/ports.js';
import type { OrganisationRecord } from '../domain/types.js';

export const DEFAULT_ORGANISATION_CREATE_RATE_LIMIT: RateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
};

export function toOrganisationDto(record: OrganisationRecord): Organisation {
  return {
    id: record.id,
    name: record.name,
    createdByUserId: record.createdByUserId,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/**
 * Deterministic 64-bit advisory lock key per user so concurrent create calls for the same user
 * serialize cleanly when enforcing `MAX_ORGANISATIONS_PER_USER`.
 */
export function organisationCreateLockKey(userId: string): bigint {
  return createHash('sha256').update(`tenancy:org:create:${userId}`).digest().readBigInt64BE(0);
}

export interface CreateOrganisationUseCaseInput {
  identity: AuthenticatedIdentity;
  name: string;
  requestId: string | null;
}

export interface ListOrganisationsUseCaseInput {
  identity: AuthenticatedIdentity;
  page: number;
  limit: number;
}

export interface GetOrganisationUseCaseInput {
  identity: AuthenticatedIdentity;
  organisationId: string;
}

export interface RenameOrganisationUseCaseInput {
  identity: AuthenticatedIdentity;
  organisationId: string;
  name: string;
  requestId: string | null;
}

export interface TenancyUseCases {
  createOrganisation(
    input: CreateOrganisationUseCaseInput,
  ): Promise<{ organisation: Organisation }>;
  listOrganisations(input: ListOrganisationsUseCaseInput): Promise<ListOrganisationsResponse>;
  getOrganisation(input: GetOrganisationUseCaseInput): Promise<{ organisation: Organisation }>;
  renameOrganisation(
    input: RenameOrganisationUseCaseInput,
  ): Promise<{ organisation: Organisation }>;
}

export function createTenancyUseCases(deps: {
  unitOfWork: UnitOfWork;
  organisationRepository: OrganisationRepositoryPort;
  authorizationEngine: AuthorizationEnginePort;
  auditLog: AuditLogPort;
  rateLimiter: RateLimiterPort;
  createRateLimit?: RateLimitOptions;
}): TenancyUseCases {
  const createRateLimit = deps.createRateLimit ?? DEFAULT_ORGANISATION_CREATE_RATE_LIMIT;

  return {
    async createOrganisation(
      input: CreateOrganisationUseCaseInput,
    ): Promise<{ organisation: Organisation }> {
      const accessContext = await deps.authorizationEngine.resolveAccessContext(input.identity);
      const actorType = accessContext.principalType === 'admin' ? 'admin' : 'user';

      const rateResult = await deps.rateLimiter.consume(
        `tenancy:org:create:${input.identity.userId}`,
        createRateLimit,
      );
      if (!rateResult.allowed) {
        await deps.auditLog.append({
          actorUserId: input.identity.userId,
          actorType,
          action: 'tenancy.organisation.create.rejected',
          outcome: 'rejected',
          targetType: 'organisation',
          targetId: null,
          requestId: input.requestId,
          metadata: {
            reason: 'RATE_LIMITED',
            count: rateResult.count,
            retryAfterSeconds: rateResult.retryAfterSeconds,
          },
        });
        throw new RateLimitError('Too many organisation creation attempts, please try again later');
      }

      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runWithAdvisoryLock(
          organisationCreateLockKey(input.identity.userId),
          async (tx) => {
            const existingCount = await deps.organisationRepository.countByCreatedByUserId(
              input.identity.userId,
              tx,
            );
            if (existingCount >= MAX_ORGANISATIONS_PER_USER) {
              throw new AuditRejectedError(
                {
                  actorUserId: input.identity.userId,
                  actorType,
                  action: 'tenancy.organisation.create.rejected',
                  outcome: 'rejected',
                  targetType: 'organisation',
                  targetId: null,
                  requestId: input.requestId,
                  metadata: {
                    reason: 'ORGANISATION_LIMIT_REACHED',
                    existingCount,
                    limit: MAX_ORGANISATIONS_PER_USER,
                  },
                },
                new ConflictError(
                  `You have reached the maximum of ${MAX_ORGANISATIONS_PER_USER} organisations`,
                  'ORGANISATION_LIMIT_REACHED',
                ),
              );
            }

            const { organisation } = await deps.organisationRepository.createWithOwner(
              {
                name: input.name,
                createdByUserId: input.identity.userId,
              },
              tx,
            );

            await deps.auditLog.append(
              {
                actorUserId: input.identity.userId,
                actorType,
                action: 'tenancy.organisation.created',
                outcome: 'success',
                targetType: 'organisation',
                targetId: organisation.id,
                requestId: input.requestId,
                metadata: {
                  name: organisation.name,
                },
              },
              tx,
            );

            return { organisation: toOrganisationDto(organisation) };
          },
        ),
      );
    },

    async listOrganisations(
      input: ListOrganisationsUseCaseInput,
    ): Promise<ListOrganisationsResponse> {
      const accessibleIds = await deps.authorizationEngine.findAccessibleOrganisationIds(
        input.identity,
      );
      const total = accessibleIds.length;
      const totalPages = total === 0 ? 0 : Math.ceil(total / input.limit);
      const offset = (input.page - 1) * input.limit;
      const pageIds = accessibleIds.slice(offset, offset + input.limit);

      const records =
        pageIds.length === 0 ? [] : await deps.organisationRepository.listByIds(pageIds);

      return {
        items: records.map(toOrganisationDto),
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages,
        },
      };
    },

    async getOrganisation(
      input: GetOrganisationUseCaseInput,
    ): Promise<{ organisation: Organisation }> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.identity,
        input.organisationId,
        'organisation:read',
      );

      const organisation = await deps.organisationRepository.findById(scope);
      if (!organisation) {
        throw new NotFoundError('Organisation not found');
      }

      return { organisation: toOrganisationDto(organisation) };
    },

    async renameOrganisation(
      input: RenameOrganisationUseCaseInput,
    ): Promise<{ organisation: Organisation }> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.identity,
            input.organisationId,
            'organisation:write',
            tx,
          );
          const actorType = scope.accessRole === 'platform_staff' ? 'admin' : 'user';

          if (scope.accessRole !== 'owner' && scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.identity.userId,
                actorType,
                action: 'tenancy.organisation.rename.rejected',
                outcome: 'rejected',
                targetType: 'organisation',
                targetId: scope.organisationId,
                requestId: input.requestId,
                metadata: {
                  reason: 'INSUFFICIENT_ORGANISATION_ROLE',
                  accessRole: scope.accessRole,
                },
              },
              new ForbiddenError(
                'Only an organisation owner or platform administrator can rename an organisation',
              ),
            );
          }

          const existing = await deps.organisationRepository.findById(scope, tx);
          if (!existing) {
            throw new NotFoundError('Organisation not found');
          }

          if (existing.name === input.name) {
            await deps.auditLog.append(
              {
                actorUserId: input.identity.userId,
                actorType,
                action: 'tenancy.organisation.renamed',
                outcome: 'noop',
                targetType: 'organisation',
                targetId: existing.id,
                requestId: input.requestId,
                metadata: {
                  previousName: existing.name,
                  name: input.name,
                },
              },
              tx,
            );
            return { organisation: toOrganisationDto(existing) };
          }

          const updated = await deps.organisationRepository.updateName(scope, input.name, tx);
          if (!updated) {
            throw new NotFoundError('Organisation not found');
          }

          await deps.auditLog.append(
            {
              actorUserId: input.identity.userId,
              actorType,
              action: 'tenancy.organisation.renamed',
              outcome: 'success',
              targetType: 'organisation',
              targetId: updated.id,
              requestId: input.requestId,
              metadata: {
                previousName: existing.name,
                name: updated.name,
              },
            },
            tx,
          );

          return { organisation: toOrganisationDto(updated) };
        }),
      );
    },
  };
}
