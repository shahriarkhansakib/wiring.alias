import { z } from 'zod';
import { PlatformRoleKeySchema } from './access.js';

export const PlatformAdminStatusSchema = z.enum(['active', 'revoked']);

export type PlatformAdminStatus = z.infer<typeof PlatformAdminStatusSchema>;

export const PlatformStatusResponseSchema = z.object({
  status: z.literal('operational'),
  service: z.string(),
  database: z.literal('connected'),
  activeAdminCount: z.number().int().min(0),
  requirePlatformMfa: z.boolean(),
  actor: z.object({
    userId: z.uuid(),
    email: z.email(),
    roleKey: PlatformRoleKeySchema,
  }),
  timestamp: z.string(),
});

export type PlatformStatusResponse = z.infer<typeof PlatformStatusResponseSchema>;
export const PlatformStatusDtoSchema = PlatformStatusResponseSchema;
export type PlatformStatusDto = PlatformStatusResponse;

export const PlatformAdminItemSchema = z.object({
  assignmentId: z.uuid(),
  userId: z.uuid(),
  email: z.email(),
  name: z.string(),
  roleKey: PlatformRoleKeySchema,
  status: PlatformAdminStatusSchema,
  mfaEnabled: z.boolean(),
  createdAt: z.string(),
});

export type PlatformAdminItem = z.infer<typeof PlatformAdminItemSchema>;

export const ListPlatformAdminsResponseSchema = z.object({
  admins: z.array(PlatformAdminItemSchema),
});

export type ListPlatformAdminsResponse = z.infer<typeof ListPlatformAdminsResponseSchema>;

export const ProvisionPlatformAdminRequestSchema = z.object({
  email: z.email().trim().toLowerCase(),
  roleKey: z.literal('platform_admin').default('platform_admin'),
  reason: z.string().trim().min(1).max(240).optional(),
});

export type ProvisionPlatformAdminRequest = z.infer<typeof ProvisionPlatformAdminRequestSchema>;

export const ProvisionPlatformAdminResponseSchema = z.object({
  admin: PlatformAdminItemSchema,
});

export type ProvisionPlatformAdminResponse = z.infer<typeof ProvisionPlatformAdminResponseSchema>;

export const UpdatePlatformSecuritySettingsRequestSchema = z.object({
  requirePlatformMfa: z.boolean(),
});

export type UpdatePlatformSecuritySettingsRequest = z.infer<
  typeof UpdatePlatformSecuritySettingsRequestSchema
>;

export const PlatformSecuritySettingsDtoSchema = z.object({
  requirePlatformMfa: z.boolean(),
  updatedAt: z.string(),
  updatedByUserId: z.uuid().nullable(),
});

export type PlatformSecuritySettingsDto = z.infer<typeof PlatformSecuritySettingsDtoSchema>;

export const PlatformInviteStatusSchema = z.enum(['pending', 'used', 'revoked', 'expired']);

export type PlatformInviteStatus = z.infer<typeof PlatformInviteStatusSchema>;

export const PlatformInviteUserSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
});

export type PlatformInviteUserSummary = z.infer<typeof PlatformInviteUserSummarySchema>;

export const PlatformInviteItemSchema = z.object({
  id: z.uuid(),
  roleKey: PlatformRoleKeySchema,
  status: PlatformInviteStatusSchema,
  expiresAt: z.string(),
  usedAt: z.string().nullable(),
  usedByUser: PlatformInviteUserSummarySchema.nullable(),
  revokedAt: z.string().nullable(),
  createdByUser: PlatformInviteUserSummarySchema.nullable(),
  createdAt: z.string(),
});

export type PlatformInviteItem = z.infer<typeof PlatformInviteItemSchema>;

export const ListPlatformInvitesResponseSchema = z.object({
  invites: z.array(PlatformInviteItemSchema),
});

export type ListPlatformInvitesResponse = z.infer<typeof ListPlatformInvitesResponseSchema>;

export const CreatePlatformInviteRequestSchema = z.object({
  roleKey: z.literal('platform_admin').default('platform_admin'),
  expiresInHours: z.number().int().min(1).max(720).default(168),
});

export type CreatePlatformInviteRequest = z.infer<typeof CreatePlatformInviteRequestSchema>;

export const CreatePlatformInviteResponseSchema = z.object({
  invite: PlatformInviteItemSchema,
  token: z.string().min(1),
});

export type CreatePlatformInviteResponse = z.infer<typeof CreatePlatformInviteResponseSchema>;

export const RevokePlatformInviteParamsSchema = z.object({
  id: z.uuid(),
});

export type RevokePlatformInviteParams = z.infer<typeof RevokePlatformInviteParamsSchema>;

export const RevokePlatformInviteResponseSchema = z.object({
  invite: PlatformInviteItemSchema,
});

export type RevokePlatformInviteResponse = z.infer<typeof RevokePlatformInviteResponseSchema>;

export const PlatformInviteTokenRequestSchema = z.object({
  token: z.string().trim().min(1).max(256),
});

export type PlatformInviteTokenRequest = z.infer<typeof PlatformInviteTokenRequestSchema>;

export const PreviewPlatformInviteResponseSchema = z.object({
  valid: z.literal(true),
  roleKey: PlatformRoleKeySchema,
  expiresAt: z.string(),
});

export type PreviewPlatformInviteResponse = z.infer<typeof PreviewPlatformInviteResponseSchema>;

export const AcceptPlatformInviteResponseSchema = z.object({
  assignmentId: z.uuid(),
  roleKey: PlatformRoleKeySchema,
});

export type AcceptPlatformInviteResponse = z.infer<typeof AcceptPlatformInviteResponseSchema>;
