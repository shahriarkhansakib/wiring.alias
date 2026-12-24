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

    it('keeps the query and the hash', () => {
      const path = '/admin/campaign?client=1&campaign=2&step=live#results';
      expect(sanitizeNextPath(path)).toBe(path);
    });
  });

  describe('edge cases', () => {
    it('handles array query parameters and trims surrounding spaces', () => {
      expect(sanitizeNextPath([' /invite/first ', '/invite/second'])).toBe('/invite/first');
      expect(withNextParam('/sign-up', null)).toBe('/sign-up');
      expect(withNextParam('/sign-up', undefined)).toBe('/sign-up');
    });

    it.each([
      '/',
      '/app/বাংলা?name=কেক',
      '/app/%E0%A6%95?next=%2F%2Fexample.com',
      '/app/../admin',
      '/app?url=https://example.com',
    ])('keeps %s, which stays inside the app', (path) => {
      expect(sanitizeNextPath(path)).toBe(path);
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

    it.each([
      '/\t/evil.example',
      '/\n/evil.example',
      '\t//evil.example',
      '/\u0000/evil.example',
      '/app\\..\\..',
      '/.//evil.example',
      '/app/..//evil.example',
      '/%2e%2e//evil.example',
      '///evil.example',
      'javascript:alert(1)',
    ])('ignores %j', (value) => {
      expect(sanitizeNextPath(value)).toBeNull();
      expect(withNextParam('/sign-in', value)).toBe('/sign-in');
    });
  });
});
