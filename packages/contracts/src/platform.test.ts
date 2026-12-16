import { describe, expect, it } from 'vitest';
import {
  AcceptPlatformInviteResponseSchema,
  CreatePlatformInviteRequestSchema,
  CreatePlatformInviteResponseSchema,
  ListPlatformAdminsResponseSchema,
  ListPlatformInvitesResponseSchema,
  PlatformAdminItemSchema,
  PlatformAdminStatusSchema,
  PlatformInviteItemSchema,
  PlatformInviteStatusSchema,
  PlatformInviteTokenRequestSchema,
  PlatformSecuritySettingsDtoSchema,
  PlatformStatusResponseSchema,
  PreviewPlatformInviteResponseSchema,
  ProvisionPlatformAdminRequestSchema,
  ProvisionPlatformAdminResponseSchema,
  RevokePlatformInviteParamsSchema,
  RevokePlatformInviteResponseSchema,
  UpdatePlatformSecuritySettingsRequestSchema,
} from './index.js';

const admin = {
  assignmentId: '1b4e28ba-2fa1-4d3b-a2a4-7d2c1f3e5a60',
  userId: '3f2b8c1e-5a4d-4e7f-9b21-0c6d8a1e4f10',
  email: 'nusrat@example.com',
  name: 'Nusrat Jahan',
  roleKey: 'platform_admin',
  status: 'active',
  mfaEnabled: true,
  createdAt: '2026-12-15T10:00:00.000Z',
};

const status = {
  status: 'operational',
  service: 'alias-api',
  database: 'connected',
  activeAdminCount: 2,
  requirePlatformMfa: true,
  actor: { userId: admin.userId, email: admin.email, roleKey: 'super_admin' },
  timestamp: '2026-12-15T10:00:00.000Z',
};

describe('platform contracts', () => {
  describe('happy paths', () => {
    it('parses the platform status', () => {
      expect(PlatformStatusResponseSchema.parse(status)).toEqual(status);
    });

    it('parses an admin item and a list of them', () => {
      expect(PlatformAdminItemSchema.parse(admin)).toEqual(admin);
      expect(ListPlatformAdminsResponseSchema.parse({ admins: [admin] }).admins).toHaveLength(1);
    });

    it('parses a provision request and response', () => {
      const request = ProvisionPlatformAdminRequestSchema.parse({
        email: 'new.admin@example.com',
        roleKey: 'platform_admin',
        reason: 'Joined the support team',
      });
      expect(request.reason).toBe('Joined the support team');
      expect(ProvisionPlatformAdminResponseSchema.parse({ admin }).admin).toEqual(admin);
    });

    it('parses the security settings request and DTO', () => {
      expect(
        UpdatePlatformSecuritySettingsRequestSchema.parse({ requirePlatformMfa: false }),
      ).toEqual({ requirePlatformMfa: false });
      const dto = {
        requirePlatformMfa: true,
        updatedAt: '2026-12-15T10:00:00.000Z',
        updatedByUserId: admin.userId,
      };
      expect(PlatformSecuritySettingsDtoSchema.parse(dto)).toEqual(dto);
    });

    it('parses staff invite create, list, revoke, preview and accept schemas', () => {
      const invite = {
        id: '2b4e28ba-2fa1-4d3b-a2a4-7d2c1f3e5a61',
        roleKey: 'platform_admin',
        status: 'pending',
        expiresAt: '2026-12-22T10:00:00.000Z',
        usedAt: null,
        usedByUser: null,
        revokedAt: null,
        createdByUser: { id: admin.userId, name: admin.name, email: admin.email },
        createdAt: '2026-12-15T10:00:00.000Z',
      };
      expect(PlatformInviteItemSchema.parse(invite)).toEqual(invite);
      expect(ListPlatformInvitesResponseSchema.parse({ invites: [invite] }).invites).toHaveLength(
        1,
      );
      expect(
        CreatePlatformInviteRequestSchema.parse({
          roleKey: 'platform_admin',
          expiresInHours: 48,
        }),
      ).toEqual({ roleKey: 'platform_admin', expiresInHours: 48 });
      expect(
        CreatePlatformInviteResponseSchema.parse({ invite, token: 'raw-invite-token' }).token,
      ).toBe('raw-invite-token');
      expect(RevokePlatformInviteParamsSchema.parse({ id: invite.id }).id).toBe(invite.id);
      expect(RevokePlatformInviteResponseSchema.parse({ invite }).invite).toEqual(invite);
      expect(PlatformInviteTokenRequestSchema.parse({ token: '  abc  ' }).token).toBe('abc');
      expect(
        PreviewPlatformInviteResponseSchema.parse({
          valid: true,
          roleKey: 'platform_admin',
          expiresAt: invite.expiresAt,
        }).valid,
      ).toBe(true);
      expect(
        AcceptPlatformInviteResponseSchema.parse({
          assignmentId: admin.assignmentId,
          roleKey: 'platform_admin',
        }).roleKey,
      ).toBe('platform_admin');
    });
  });

  describe('edge cases', () => {
    it('accepts an empty admin list', () => {
      expect(ListPlatformAdminsResponseSchema.parse({ admins: [] }).admins).toEqual([]);
    });

    it('accepts a revoked admin', () => {
      expect(PlatformAdminItemSchema.parse({ ...admin, status: 'revoked' }).status).toBe('revoked');
    });

    it('lower-cases the provisioned email', () => {
      expect(
        ProvisionPlatformAdminRequestSchema.parse({ email: 'New.Admin@Example.COM' }).email,
      ).toBe('new.admin@example.com');
    });

    it('defaults the provisioned role to platform_admin', () => {
      expect(ProvisionPlatformAdminRequestSchema.parse({ email: 'a@example.com' }).roleKey).toBe(
        'platform_admin',
      );
    });

    it('accepts a reason of exactly 240 characters and trims whitespace', () => {
      const reason = 'a'.repeat(240);
      expect(
        ProvisionPlatformAdminRequestSchema.parse({
          email: 'a@example.com',
          reason: `  ${reason} `,
        }).reason,
      ).toBe(reason);
    });

    it('accepts a null updatedByUserId (settings never changed by a person)', () => {
      expect(
        PlatformSecuritySettingsDtoSchema.parse({
          requirePlatformMfa: false,
          updatedAt: '2026-12-15T10:00:00.000Z',
          updatedByUserId: null,
        }).updatedByUserId,
      ).toBeNull();
    });

    it('defaults invite creation to platform_admin and 168 hours and accepts boundary hours', () => {
      expect(CreatePlatformInviteRequestSchema.parse({})).toEqual({
        roleKey: 'platform_admin',
        expiresInHours: 168,
      });
      expect(CreatePlatformInviteRequestSchema.parse({ expiresInHours: 1 }).expiresInHours).toBe(1);
      expect(CreatePlatformInviteRequestSchema.parse({ expiresInHours: 720 }).expiresInHours).toBe(
        720,
      );
      expect(PlatformInviteStatusSchema.parse('expired')).toBe('expired');
    });
  });

  describe('error cases', () => {
    it('rejects an unknown admin status', () => {
      expect(PlatformAdminStatusSchema.safeParse('suspended').success).toBe(false);
    });

    it('rejects provisioning a super admin: only platform_admin may be provisioned', () => {
      expect(
        ProvisionPlatformAdminRequestSchema.safeParse({
          email: 'a@example.com',
          roleKey: 'super_admin',
        }).success,
      ).toBe(false);
    });

    it('rejects an invalid provision email', () => {
      expect(ProvisionPlatformAdminRequestSchema.safeParse({ email: 'nope' }).success).toBe(false);
    });

    it('rejects a provision email padded with spaces (Zod 4 quirk: the format check runs before the trim)', () => {
      expect(
        ProvisionPlatformAdminRequestSchema.safeParse({ email: ' a@example.com ' }).success,
      ).toBe(false);
    });

    it('rejects a blank reason and one over 240 characters', () => {
      expect(
        ProvisionPlatformAdminRequestSchema.safeParse({ email: 'a@example.com', reason: '   ' })
          .success,
      ).toBe(false);
      expect(
        ProvisionPlatformAdminRequestSchema.safeParse({
          email: 'a@example.com',
          reason: 'a'.repeat(241),
        }).success,
      ).toBe(false);
    });

    it('rejects a negative admin count', () => {
      expect(
        PlatformStatusResponseSchema.safeParse({ ...status, activeAdminCount: -1 }).success,
      ).toBe(false);
    });

    it('rejects a status other than operational', () => {
      expect(PlatformStatusResponseSchema.safeParse({ ...status, status: 'down' }).success).toBe(
        false,
      );
    });

    it('rejects an admin item whose ids are not UUIDs', () => {
      expect(PlatformAdminItemSchema.safeParse({ ...admin, assignmentId: 'x' }).success).toBe(
        false,
      );
    });

    it('rejects a non-boolean MFA setting', () => {
      expect(
        UpdatePlatformSecuritySettingsRequestSchema.safeParse({ requirePlatformMfa: 'true' })
          .success,
      ).toBe(false);
    });

    it('rejects invalid invite creation, status, and token payloads', () => {
      expect(CreatePlatformInviteRequestSchema.safeParse({ roleKey: 'super_admin' }).success).toBe(
        false,
      );
      expect(CreatePlatformInviteRequestSchema.safeParse({ expiresInHours: 0 }).success).toBe(
        false,
      );
      expect(CreatePlatformInviteRequestSchema.safeParse({ expiresInHours: 721 }).success).toBe(
        false,
      );
      expect(PlatformInviteStatusSchema.safeParse('cancelled').success).toBe(false);
      expect(PlatformInviteTokenRequestSchema.safeParse({ token: '   ' }).success).toBe(false);
      expect(RevokePlatformInviteParamsSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
    });
  });
});
