// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT_INBOX_RETURN_KEY,
  isValidClientReturnPath,
  readClientReturnPath,
  recordClientReturnPath,
  returnLabelKeyFor,
} from './client-inbox-return';

describe('client-inbox-return', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  describe('happy paths', () => {
    it('records and reads client routes including query parameters', () => {
      const path = '/app/campaigns?org=org-kanchan-bake-house&step=brief';
      recordClientReturnPath(path);
      expect(readClientReturnPath()).toBe(path);
      expect(returnLabelKeyFor(path)).toBe('campaign');
    });

    it('maps known client sections to contextual label keys', () => {
      expect(returnLabelKeyFor('/app')).toBe('home');
      expect(returnLabelKeyFor('/app/campaigns')).toBe('campaign');
      expect(returnLabelKeyFor('/app/campaigns/campaign-1')).toBe('campaign');
      expect(returnLabelKeyFor('/app/settings')).toBe('settings');
      expect(returnLabelKeyFor('/app/settings?tab=profile')).toBe('settings');
      expect(returnLabelKeyFor('/app/history')).toBe('history');
    });
  });

  describe('edge cases', () => {
    it('falls back to /app when nothing has been recorded yet', () => {
      expect(readClientReturnPath()).toBe('/app');
    });

    it('ignores /app/chat so visiting Inbox never overwrites the previous page', () => {
      recordClientReturnPath('/app/settings');
      recordClientReturnPath('/app/chat');
      recordClientReturnPath('/app/chat?from=sidebar');
      expect(readClientReturnPath()).toBe('/app/settings');
    });

    it('uses the default label key for an unrecognised /app sub-route', () => {
      expect(returnLabelKeyFor('/app/other')).toBe('default');
    });
  });

  describe('error cases', () => {
    it('rejects external, protocol-relative, and non-client paths', () => {
      for (const bad of [
        '',
        '/',
        '/admin',
        '/admin/inbox',
        '/chat',
        '/app/chat',
        '/app/chat/123',
        '/appx',
        'https://example.com/app',
        '//example.com/app',
      ]) {
        expect(isValidClientReturnPath(bad), bad).toBe(false);
        recordClientReturnPath(bad);
      }
      expect(window.sessionStorage.getItem(CLIENT_INBOX_RETURN_KEY)).toBeNull();
      expect(readClientReturnPath()).toBe('/app');
    });

    it('falls back to /app when sessionStorage holds a tampered value or throws', () => {
      window.sessionStorage.setItem(CLIENT_INBOX_RETURN_KEY, '/admin');
      expect(readClientReturnPath()).toBe('/app');

      vi.spyOn(window.sessionStorage, 'getItem').mockImplementation(() => {
        throw new Error('Storage blocked');
      });
      vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => {
        throw new Error('Storage blocked');
      });
      expect(() => recordClientReturnPath('/app/settings')).not.toThrow();
      expect(readClientReturnPath()).toBe('/app');
    });
  });
});
