import type { RunStage } from '@alias/contracts';
import type { AuthenticatedIdentity } from '../../authn/index.js';

export interface CampaignRecord {
  id: string;
  organisationId: string;
  number: number;
  name: string;
  stage: RunStage;
  startedAt: Date;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCampaignRecordInput {
  name: string;
  stage: RunStage;
  createdByUserId: string;
}

export interface CreateCampaignInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  name: string;
  stage?: RunStage;
  requestId: string | null;
}

export interface ListCampaignsInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  page: number;
  limit: number;
}

export interface GetCampaignInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  campaignId: string;
}

export interface RenameCampaignInput {
  actor: AuthenticatedIdentity;
  organisationId: string;
  campaignId: string;
  name: string;
  requestId: string | null;
}
