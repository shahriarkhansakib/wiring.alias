import type { OrganisationMemberRole } from '@alias/contracts';

export type { OrganisationMemberRole };

export interface OrganisationRecord {
  id: string;
  name: string;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganisationMemberRecord {
  id: string;
  organisationId: string;
  userId: string;
  role: OrganisationMemberRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface BrandRecord {
  id: string;
  organisationId: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}
