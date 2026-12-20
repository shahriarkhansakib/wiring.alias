import {
  buildEmptyClientFacts,
  type ClientFactsResponse,
  CreateKnowledgeFactRequestSchema,
  type DeleteKnowledgeFactResponse,
  type KnowledgeFactDto,
  type KnowledgeFactResponse,
  KnowledgeSourceSchema,
  type ListKnowledgeFactsResponse,
  normalizeClientFactsData,
  UpdateClientFactsRequestSchema,
  UpdateKnowledgeFactRequestSchema,
} from '@alias/contracts';
import {
  type AuditLogPort,
  AuditRejectedError,
  runWithRejectionAudit,
} from '../../../shared/audit.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type {
  AuthorizationEnginePort,
  OrganisationAccessRole,
  OrganisationScope,
} from '../../authz/index.js';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from '../domain/ports.js';
import type {
  AddClientKnowledgeFactInput,
  DeleteKnowledgeFactInput,
  GetClientFactsInput,
  GetKnowledgeFactInput,
  KnowledgeFactRecord,
  ListKnowledgeFactsInput,
  UpdateClientFactInput,
  UpdateKnowledgeFactInput,
} from '../domain/types.js';

function actorTypeForScope(accessRole: OrganisationAccessRole): 'admin' | 'user' {
  return accessRole === 'platform_staff' ? 'admin' : 'user';
}

function toKnowledgeFactDto(record: KnowledgeFactRecord): KnowledgeFactDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    campaignId: record.campaignId,
    statement: record.statement,
    source: record.source,
    createdByUserId: record.createdByUserId,
    learnedAt: record.learnedAt.toISOString(),
  };
}

export interface FactsUseCases {
  getClientFacts(input: GetClientFactsInput): Promise<ClientFactsResponse>;
  updateClientFact(input: UpdateClientFactInput): Promise<ClientFactsResponse>;
  listKnowledgeFacts(input: ListKnowledgeFactsInput): Promise<ListKnowledgeFactsResponse>;
  getKnowledgeFact(input: GetKnowledgeFactInput): Promise<KnowledgeFactResponse>;
  addClientKnowledgeFact(input: AddClientKnowledgeFactInput): Promise<KnowledgeFactResponse>;
  updateKnowledgeFact(input: UpdateKnowledgeFactInput): Promise<KnowledgeFactResponse>;
  deleteKnowledgeFact(input: DeleteKnowledgeFactInput): Promise<DeleteKnowledgeFactResponse>;
}

export function createFactsUseCases(deps: {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  clientFactsRepository: ClientFactsRepositoryPort;
  knowledgeFactsRepository: KnowledgeFactsRepositoryPort;
  auditLog: AuditLogPort;
  campaignExistsInOrg?: (
    scope: OrganisationScope,
    campaignId: string,
    tx?: TransactionContext,
  ) => Promise<boolean>;
}): FactsUseCases {
  return {
    async getClientFacts(input: GetClientFactsInput): Promise<ClientFactsResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:facts:read',
      );

      if (scope.accessRole !== 'platform_staff') {
        throw new ForbiddenError('Only Alias staff may read client facts');
      }

      const record = await deps.clientFactsRepository.findByOrganisation(scope);
      if (!record) {
        return {
          clientFacts: buildEmptyClientFacts(scope.organisationId),
          createdAt: null,
          updatedAt: null,
        };
      }

      return {
        clientFacts: normalizeClientFactsData(scope.organisationId, record.data),
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
      };
    },

    async updateClientFact(input: UpdateClientFactInput): Promise<ClientFactsResponse> {
      const parsed = UpdateClientFactsRequestSchema.safeParse(input.patch);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? 'Invalid client fact update payload',
        );
      }

      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:facts:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (scope.accessRole !== 'platform_staff') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'facts.client_facts.update.rejected',
                outcome: 'rejected',
                targetType: 'client_facts',
                targetId: scope.organisationId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'STAFF_ONLY',
                },
              },
              new ForbiddenError('Only Alias staff may update client facts'),
            );
          }

          const updated = await deps.clientFactsRepository.mergeData(scope, parsed.data, tx);
          const clientFacts = normalizeClientFactsData(scope.organisationId, updated.data);

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'facts.client_facts.updated',
              outcome: 'success',
              targetType: 'client_facts',
              targetId: updated.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                updatedFields: Object.keys(parsed.data),
              },
            },
            tx,
          );

          return {
            clientFacts,
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
          };
        }),
      );
    },

    async listKnowledgeFacts(input: ListKnowledgeFactsInput): Promise<ListKnowledgeFactsResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:facts:read',
      );

      const { items, total } = await deps.knowledgeFactsRepository.listByOrganisation(scope, {
        campaignId: input.campaignId,
        page: input.page,
        limit: input.limit,
      });

      const totalPages = total === 0 ? 0 : Math.ceil(total / input.limit);
      return {
        items: items.map(toKnowledgeFactDto),
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages,
        },
      };
    },

    async getKnowledgeFact(input: GetKnowledgeFactInput): Promise<KnowledgeFactResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:facts:read',
      );

      const fact = await deps.knowledgeFactsRepository.findById(scope, input.factId);
      if (!fact) {
        throw new NotFoundError('Knowledge fact not found');
      }

      return { fact: toKnowledgeFactDto(fact) };
    },

    async addClientKnowledgeFact(
      input: AddClientKnowledgeFactInput,
    ): Promise<KnowledgeFactResponse> {
      if (input.source !== undefined && !KnowledgeSourceSchema.safeParse(input.source).success) {
        throw new ValidationError('Invalid knowledge fact source');
      }

      const parsed = CreateKnowledgeFactRequestSchema.safeParse({
        statement: input.statement,
        campaignId: input.campaignId,
        source: input.source,
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? 'Invalid knowledge fact payload',
        );
      }

      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:facts:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          if (parsed.data.source !== undefined && parsed.data.source !== 'chat') {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'facts.knowledge.create.rejected',
                outcome: 'rejected',
                targetType: 'knowledge_fact',
                targetId: null,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  source: parsed.data.source,
                  reason: 'RESERVED_SOURCE',
                },
              },
              new ForbiddenError(
                `Source "${parsed.data.source}" is reserved for server workflows; only "chat" is permitted.`,
              ),
            );
          }

          if (parsed.data.campaignId && deps.campaignExistsInOrg) {
            const exists = await deps.campaignExistsInOrg(scope, parsed.data.campaignId, tx);
            if (!exists) {
              throw new AuditRejectedError(
                {
                  actorUserId: input.actor.userId,
                  actorType,
                  action: 'facts.knowledge.create.rejected',
                  outcome: 'rejected',
                  targetType: 'knowledge_fact',
                  targetId: null,
                  requestId: input.requestId,
                  metadata: {
                    organisationId: scope.organisationId,
                    campaignId: parsed.data.campaignId,
                    reason: 'CAMPAIGN_NOT_FOUND',
                  },
                },
                new NotFoundError('Campaign not found'),
              );
            }
          }

          const created = await deps.knowledgeFactsRepository.create(
            scope,
            {
              campaignId: parsed.data.campaignId ?? null,
              statement: parsed.data.statement,
              source: 'chat',
              createdByUserId: input.actor.userId,
            },
            tx,
          );

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'facts.knowledge.created',
              outcome: 'success',
              targetType: 'knowledge_fact',
              targetId: created.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
                source: created.source,
                campaignId: created.campaignId,
              },
            },
            tx,
          );

          return { fact: toKnowledgeFactDto(created) };
        }),
      );
    },

    async updateKnowledgeFact(input: UpdateKnowledgeFactInput): Promise<KnowledgeFactResponse> {
      const parsed = UpdateKnowledgeFactRequestSchema.safeParse({
        statement: input.statement,
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? 'Invalid knowledge fact statement',
        );
      }

      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:facts:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          const updated = await deps.knowledgeFactsRepository.updateStatement(
            scope,
            input.factId,
            parsed.data.statement,
            tx,
          );
          if (!updated) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'facts.knowledge.update.rejected',
                outcome: 'rejected',
                targetType: 'knowledge_fact',
                targetId: input.factId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'NOT_FOUND',
                },
              },
              new NotFoundError('Knowledge fact not found'),
            );
          }

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'facts.knowledge.updated',
              outcome: 'success',
              targetType: 'knowledge_fact',
              targetId: updated.id,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
              },
            },
            tx,
          );

          return { fact: toKnowledgeFactDto(updated) };
        }),
      );
    },

    async deleteKnowledgeFact(
      input: DeleteKnowledgeFactInput,
    ): Promise<DeleteKnowledgeFactResponse> {
      return runWithRejectionAudit(deps.auditLog, () =>
        deps.unitOfWork.runInTransaction(async (tx) => {
          const scope = await deps.authorizationEngine.authorizeOrganisation(
            input.actor,
            input.organisationId,
            'organisation:facts:write',
            tx,
          );
          const actorType = actorTypeForScope(scope.accessRole);

          const deleted = await deps.knowledgeFactsRepository.deleteById(scope, input.factId, tx);
          if (!deleted) {
            throw new AuditRejectedError(
              {
                actorUserId: input.actor.userId,
                actorType,
                action: 'facts.knowledge.delete.rejected',
                outcome: 'rejected',
                targetType: 'knowledge_fact',
                targetId: input.factId,
                requestId: input.requestId,
                metadata: {
                  organisationId: scope.organisationId,
                  reason: 'NOT_FOUND',
                },
              },
              new NotFoundError('Knowledge fact not found'),
            );
          }

          await deps.auditLog.append(
            {
              actorUserId: input.actor.userId,
              actorType,
              action: 'facts.knowledge.deleted',
              outcome: 'success',
              targetType: 'knowledge_fact',
              targetId: input.factId,
              requestId: input.requestId,
              metadata: {
                organisationId: scope.organisationId,
              },
            },
            tx,
          );

          return { deleted: true, id: input.factId };
        }),
      );
    },
  };
}
