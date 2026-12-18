import { z } from 'zod';
import { IsoDateTimeSchema } from './ids-and-times.js';

export const ORGANISATION_NAME_MAX_LENGTH = 200;
export const BRAND_NAME_MAX_LENGTH = 200;
export const MAX_ORGANISATIONS_PER_USER = 5;

export const OrganisationMemberRoleSchema = z.enum(['owner', 'member']);
export type OrganisationMemberRole = z.infer<typeof OrganisationMemberRoleSchema>;

export const OrganisationNameSchema = z.string().trim().min(1).max(ORGANISATION_NAME_MAX_LENGTH);
export const BrandNameSchema = z.string().trim().min(1).max(BRAND_NAME_MAX_LENGTH);

export const OrganisationSchema = z.object({
  id: z.uuid(),
  name: OrganisationNameSchema,
  createdByUserId: z.uuid(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Organisation = z.infer<typeof OrganisationSchema>;

export const OrganisationMemberSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  userId: z.uuid(),
  role: OrganisationMemberRoleSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type OrganisationMember = z.infer<typeof OrganisationMemberSchema>;

export const BrandSchema = z.object({
  id: z.uuid(),
  organisationId: z.uuid(),
  name: BrandNameSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Brand = z.infer<typeof BrandSchema>;
