import { z } from 'zod';
import { IsoDateTimeSchema } from './ids-and-times.js';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './pagination.js';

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

export const OrganisationIdParamsSchema = z.object({
  id: z.uuid(),
});
export type OrganisationIdParams = z.infer<typeof OrganisationIdParamsSchema>;

export const CreateOrganisationRequestSchema = z.object({
  name: OrganisationNameSchema,
});
export type CreateOrganisationRequest = z.infer<typeof CreateOrganisationRequestSchema>;

export const CreateOrganisationResponseSchema = z.object({
  organisation: OrganisationSchema,
});
export type CreateOrganisationResponse = z.infer<typeof CreateOrganisationResponseSchema>;

export const GetOrganisationResponseSchema = z.object({
  organisation: OrganisationSchema,
});
export type GetOrganisationResponse = z.infer<typeof GetOrganisationResponseSchema>;

export const RenameOrganisationRequestSchema = z.object({
  name: OrganisationNameSchema,
});
export type RenameOrganisationRequest = z.infer<typeof RenameOrganisationRequestSchema>;

export const RenameOrganisationResponseSchema = z.object({
  organisation: OrganisationSchema,
});
export type RenameOrganisationResponse = z.infer<typeof RenameOrganisationResponseSchema>;

export const ListOrganisationsQuerySchema = PaginationQuerySchema;
export type ListOrganisationsQuery = z.infer<typeof ListOrganisationsQuerySchema>;

export const ListOrganisationsResponseSchema = createPaginatedResponseSchema(OrganisationSchema);
export type ListOrganisationsResponse = z.infer<typeof ListOrganisationsResponseSchema>;
