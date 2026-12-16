import { describe, expect, it } from 'vitest';
import { sanitizeNextPath, withNextParam } from './safe-redirect';

describe('safe redirect helpers', () => {
  describe('happy paths', () => {
    it('keeps valid relative paths and builds query params', () => {
      expect(sanitizeNextPath('/invite/abc-123')).toBe('/invite/abc-123');
      expect(sanitizeNextPath('/admin/staff?tab=invites')).toBe('/admin/staff?tab=invites');
      expect(withNextParam('/sign-in', '/invite/abc-123')).toBe(
        '/sign-in?next=%2Finvite%2Fabc-123',
      );
    });
  });

  describe('edge cases', () => {
    it('handles array query parameters and trims surrounding spaces', () => {
      expect(sanitizeNextPath([' /invite/first ', '/invite/second'])).toBe('/invite/first');
      expect(withNextParam('/sign-up', null)).toBe('/sign-up');
      expect(withNextParam('/sign-up', undefined)).toBe('/sign-up');
    });
  });

  describe('error cases', () => {
    it('rejects external URLs, protocol-relative paths, backslash paths, and control chars', () => {
      expect(sanitizeNextPath('https://evil.example/invite/abc')).toBeNull();
      expect(sanitizeNextPath('//evil.example/invite/abc')).toBeNull();
      expect(sanitizeNextPath('/\\evil.example')).toBeNull();
      expect(sanitizeNextPath('invite/no-leading-slash')).toBeNull();
      expect(sanitizeNextPath('/invite/abc\r\n')).toBeNull();
      expect(sanitizeNextPath('')).toBeNull();
      expect(withNextParam('/sign-in', 'https://evil.example')).toBe('/sign-in');
    });
  });
});
