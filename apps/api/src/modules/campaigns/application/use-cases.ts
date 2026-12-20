import { type CampaignDto, type ListCampaignsResponse, mapRunStageToStep } from '@alias/contracts';
import type { AuditLogPort } from '../../../shared/audit.js';
import { NotFoundError } from '../../../shared/errors.js';
import type { UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthorizationEnginePort, OrganisationAccessRole } from '../../authz/index.js';
import type { CampaignRepositoryPort } from '../domain/ports.js';
import type {
  CampaignRecord,
  CreateCampaignInput,
  GetCampaignInput,
  ListCampaignsInput,
  RenameCampaignInput,
} from '../domain/types.js';

function toCampaignDto(record: CampaignRecord): CampaignDto {
  return {
    id: record.id,
    organisationId: record.organisationId,
    number: record.number,
    name: record.name,
    stage: record.stage,
    step: mapRunStageToStep(record.stage),
    startedAt: record.startedAt.toISOString(),
    createdByUserId: record.createdByUserId,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function actorTypeForScope(accessRole: OrganisationAccessRole): 'admin' | 'user' {
  return accessRole === 'platform_staff' ? 'admin' : 'user';
}

export interface CampaignsUseCases {
  createCampaign(input: CreateCampaignInput): Promise<CampaignDto>;
  listCampaigns(input: ListCampaignsInput): Promise<ListCampaignsResponse>;
  getCampaign(input: GetCampaignInput): Promise<CampaignDto>;
  renameCampaign(input: RenameCampaignInput): Promise<CampaignDto>;
}

export function createCampaignsUseCases(deps: {
  unitOfWork: UnitOfWork;
  authorizationEngine: AuthorizationEnginePort;
  campaignRepository: CampaignRepositoryPort;
  auditLog: AuditLogPort;
}): CampaignsUseCases {
  return {
    async createCampaign(input: CreateCampaignInput): Promise<CampaignDto> {
      const trimmedName = input.name.trim();

      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:campaigns:write',
          tx,
        );

        const created = await deps.campaignRepository.createNext(
          scope,
          {
            name: trimmedName,
            stage: input.stage ?? 'brief',
            createdByUserId: input.actor.userId,
          },
          tx,
        );

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: actorTypeForScope(scope.accessRole),
            action: 'campaigns.created',
            outcome: 'success',
            targetType: 'campaign',
            targetId: created.id,
            requestId: input.requestId,
            metadata: {
              organisationId: scope.organisationId,
              number: created.number,
              stage: created.stage,
            },
          },
          tx,
        );

        return toCampaignDto(created);
      });
    },

    async listCampaigns(input: ListCampaignsInput): Promise<ListCampaignsResponse> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:campaigns:read',
      );

      const { items, total } = await deps.campaignRepository.list(scope, {
        page: input.page,
        limit: input.limit,
      });

      return {
        items: items.map(toCampaignDto),
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },

    async getCampaign(input: GetCampaignInput): Promise<CampaignDto> {
      const scope = await deps.authorizationEngine.authorizeOrganisation(
        input.actor,
        input.organisationId,
        'organisation:campaigns:read',
      );

      const campaign = await deps.campaignRepository.findById(scope, input.campaignId);
      if (!campaign) {
        throw new NotFoundError('Campaign not found');
      }

      return toCampaignDto(campaign);
    },

    async renameCampaign(input: RenameCampaignInput): Promise<CampaignDto> {
      const trimmedName = input.name.trim();

      return deps.unitOfWork.runInTransaction(async (tx) => {
        const scope = await deps.authorizationEngine.authorizeOrganisation(
          input.actor,
          input.organisationId,
          'organisation:campaigns:write',
          tx,
        );

        const updated = await deps.campaignRepository.updateName(
          scope,
          input.campaignId,
          trimmedName,
          tx,
        );
        if (!updated) {
          throw new NotFoundError('Campaign not found');
        }

        await deps.auditLog.append(
          {
            actorUserId: input.actor.userId,
            actorType: actorTypeForScope(scope.accessRole),
            action: 'campaigns.renamed',
            outcome: 'success',
            targetType: 'campaign',
            targetId: updated.id,
            requestId: input.requestId,
            metadata: {
              organisationId: scope.organisationId,
              number: updated.number,
            },
          },
          tx,
        );

        return toCampaignDto(updated);
      });
    },
  };
}
