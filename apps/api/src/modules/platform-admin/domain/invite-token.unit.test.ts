import { describe, expect, it } from 'vitest';
import { generateInviteToken, hashInviteToken, resolveInviteStatus } from './invite-token.js';

describe('invite token domain helpers', () => {
  describe('happy paths', () => {
    it('generates URL-safe random tokens and deterministic SHA-256 hex hashes', () => {
      const tokenA = generateInviteToken();
      const tokenB = generateInviteToken();
      expect(tokenA).not.toBe(tokenB);
      expect(tokenA).toMatch(/^[A-Za-z0-9_-]{43}$/);

      const hashA = hashInviteToken(tokenA);
      expect(hashA).toMatch(/^[a-f0-9]{64}$/);
      expect(hashInviteToken(tokenA)).toBe(hashA);
    });

    it('resolves pending, used, revoked, and expired invite statuses', () => {
      const now = new Date('2026-12-16T12:00:00.000Z');
      const future = new Date('2026-12-17T12:00:00.000Z');
      const past = new Date('2026-12-15T12:00:00.000Z');

      expect(resolveInviteStatus({ usedAt: null, revokedAt: null, expiresAt: future }, now)).toBe(
        'pending',
      );
      expect(resolveInviteStatus({ usedAt: now, revokedAt: null, expiresAt: future }, now)).toBe(
        'used',
      );
      expect(resolveInviteStatus({ usedAt: null, revokedAt: now, expiresAt: future }, now)).toBe(
        'revoked',
      );
      expect(resolveInviteStatus({ usedAt: null, revokedAt: null, expiresAt: past }, now)).toBe(
        'expired',
      );
    });
  });

  describe('edge cases', () => {
    it('trims surrounding whitespace before hashing a token', () => {
      const token = generateInviteToken();
      expect(hashInviteToken(`  ${token}\n`)).toBe(hashInviteToken(token));
    });

    it('treats an invite expiring at the exact current timestamp as expired', () => {
      const now = new Date('2026-12-16T12:00:00.000Z');
      expect(resolveInviteStatus({ usedAt: null, revokedAt: null, expiresAt: now }, now)).toBe(
        'expired',
      );
    });

    it('gives revoked precedence over used and expired', () => {
      const now = new Date('2026-12-16T12:00:00.000Z');
      const past = new Date('2026-12-15T12:00:00.000Z');
      expect(resolveInviteStatus({ usedAt: now, revokedAt: now, expiresAt: past }, now)).toBe(
        'revoked',
      );
    });
  });

  describe('error cases', () => {
    it('produces distinct hashes when a single character of the token is altered', () => {
      const token = generateInviteToken();
      const altered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
      expect(hashInviteToken(altered)).not.toBe(hashInviteToken(token));
    });
  });
});
