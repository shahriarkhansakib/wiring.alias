import { describe, expect, it, vi } from 'vitest';
import { fetchPlatformAdmins, PlatformAdminsApiError } from './platform-admins-api';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('platform-admins-api', () => {
  describe('happy paths', () => {
    it('fetches and parses the platform admin roster', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse({
          admins: [
            {
              assignmentId: ADMIN_ID,
              userId: USER_ID,
              email: 'nusrat@e2e.alias.local',
              name: 'Nusrat Jahan',
              roleKey: 'super_admin',
              status: 'active',
              mfaEnabled: true,
              createdAt: '2026-12-20T10:00:00.000Z',
            },
          ],
        }),
      );

      const admins = await fetchPlatformAdmins(fetchMock);
      expect(admins).toHaveLength(1);
      expect(admins[0]?.email).toBe('nusrat@e2e.alias.local');
      expect(admins[0]?.roleKey).toBe('super_admin');
    });
  });

  describe('edge cases', () => {
    it('returns an empty list when no admins are returned', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({ admins: [] }));
      expect(await fetchPlatformAdmins(fetchMock)).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('throws PlatformAdminsApiError on 403 or 500 responses', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ error: { code: 'FORBIDDEN' } }, 403));

      await expect(fetchPlatformAdmins(fetchMock)).rejects.toBeInstanceOf(PlatformAdminsApiError);
    });
  });
});
