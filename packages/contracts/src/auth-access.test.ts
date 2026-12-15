import { describe, expect, it } from 'vitest';
import {
  AccessContextResponseSchema,
  AuthenticatedUserSchema,
  CustomerWorkspaceResponseSchema,
  MeResponseSchema,
  PlatformRoleKeySchema,
  PrincipalTypeSchema,
} from './index.js';

const user = {
  userId: '3f2b8c1e-5a4d-4e7f-9b21-0c6d8a1e4f10',
  sessionId: '9a7e2d44-1c3b-4f58-8d6a-2b5c7e9f0a13',
  email: 'rahim@example.com',
  name: 'Rahim Uddin',
  emailVerified: true,
  mfaEnabled: false,
};

const accessContext = {
  principalType: 'admin',
  platformRoleKey: 'platform_admin',
  requirePlatformMfa: true,
  mfaRequired: false,
  user,
};

describe('auth and access contracts', () => {
  describe('happy paths', () => {
    it('parses an authenticated user', () => {
      expect(AuthenticatedUserSchema.parse(user)).toEqual(user);
    });

    it('parses a /me response', () => {
      expect(MeResponseSchema.parse({ user })).toEqual({ user });
    });

    it('parses an admin access context', () => {
      expect(AccessContextResponseSchema.parse(accessContext)).toEqual(accessContext);
    });

    it('parses a customer access context with no platform role', () => {
      const context = { ...accessContext, principalType: 'user', platformRoleKey: null };
      expect(AccessContextResponseSchema.parse(context).platformRoleKey).toBeNull();
    });

    it('accepts every principal type and platform role', () => {
      expect(PrincipalTypeSchema.options).toEqual(['admin', 'user']);
      expect(PlatformRoleKeySchema.options).toEqual(['super_admin', 'platform_admin']);
    });

    it('parses a customer workspace response', () => {
      const workspace = { principalType: 'user', user };
      expect(CustomerWorkspaceResponseSchema.parse(workspace)).toEqual(workspace);
    });
  });

  describe('edge cases', () => {
    it('accepts a Unicode display name', () => {
      expect(AuthenticatedUserSchema.parse({ ...user, name: 'রহিম উদ্দিন' }).name).toBe(
        'রহিম উদ্দিন',
      );
    });

    it('accepts a one-character name', () => {
      expect(AuthenticatedUserSchema.parse({ ...user, name: 'R' }).name).toBe('R');
    });

    it('keeps platformRoleKey present: null is valid, a missing key is not', () => {
      const { platformRoleKey: _omitted, ...withoutKey } = accessContext;
      expect(AccessContextResponseSchema.safeParse(withoutKey).success).toBe(false);
      expect(
        AccessContextResponseSchema.safeParse({ ...accessContext, platformRoleKey: null }).success,
      ).toBe(true);
    });
  });

  describe('error cases', () => {
    it('rejects a user id that is not a UUID', () => {
      expect(AuthenticatedUserSchema.safeParse({ ...user, userId: 'user-1' }).success).toBe(false);
    });

    it('rejects an invalid email', () => {
      expect(AuthenticatedUserSchema.safeParse({ ...user, email: 'not-an-email' }).success).toBe(
        false,
      );
    });

    it('rejects an empty name', () => {
      expect(AuthenticatedUserSchema.safeParse({ ...user, name: '' }).success).toBe(false);
    });

    it('rejects a non-boolean flag', () => {
      expect(AuthenticatedUserSchema.safeParse({ ...user, mfaEnabled: 'yes' }).success).toBe(false);
    });

    it('rejects a /me response without a user', () => {
      expect(MeResponseSchema.safeParse({}).success).toBe(false);
    });

    it('rejects an unknown principal type', () => {
      expect(
        AccessContextResponseSchema.safeParse({ ...accessContext, principalType: 'owner' }).success,
      ).toBe(false);
    });

    it('rejects an unknown platform role', () => {
      expect(
        AccessContextResponseSchema.safeParse({ ...accessContext, platformRoleKey: 'root' })
          .success,
      ).toBe(false);
    });

    it('rejects a customer workspace response with admin principalType or missing user', () => {
      expect(
        CustomerWorkspaceResponseSchema.safeParse({ principalType: 'admin', user }).success,
      ).toBe(false);
      expect(CustomerWorkspaceResponseSchema.safeParse({ principalType: 'user' }).success).toBe(
        false,
      );
    });
  });
});
