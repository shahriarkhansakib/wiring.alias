import { describe, expect, it, vi } from 'vitest';
import { fetchChatsWaitingForStaff } from './admin-inbox-api';
import { fetchCreativeQueue } from './creatives-api';
import { fetchPlannerQueue } from './plans-api';
import { listPublishingQueueApi } from './publishing-api';

const EMPTY = { items: [], pagination: { page: 1, limit: 5, total: 0, totalPages: 0 } };

function fetchReturning(body: unknown, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

// The dashboard counts depend on these filters reaching the API.
describe('staff queue filters', () => {
  describe('happy paths', () => {
    it('sends the filter of each queue', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockImplementation(async () => new Response(JSON.stringify(EMPTY)));

      await fetchChatsWaitingForStaff(5, fetchMock);
      await fetchPlannerQueue({ limit: 5, waitingForStaff: true }, fetchMock);
      await fetchCreativeQueue({ limit: 5, waitingForStaff: true }, fetchMock);
      await listPublishingQueueApi({ limit: 5, readyToPublish: true }, fetchMock);

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        '/api/v1/conversations?page=1&limit=5&waitingForStaff=true',
        '/api/v1/planner-queue?page=1&limit=5&waitingForStaff=true',
        '/api/v1/creative-queue?page=1&limit=5&waitingForStaff=true',
        '/api/v1/publishing-queue?page=1&limit=5&readyToPublish=true',
      ]);
    });
  });

  describe('edge cases', () => {
    it('leaves the filter out when the page wants everything', async () => {
      const fetchMock = fetchReturning(EMPTY);
      await fetchCreativeQueue({ limit: 20, waitingForStaff: false }, fetchMock);
      expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/creative-queue?page=1&limit=20');
    });

    it('returns the full total, not the number of listed chats', async () => {
      const fetchMock = fetchReturning({
        items: [],
        pagination: { page: 1, limit: 5, total: 12, totalPages: 3 },
      });
      expect((await fetchChatsWaitingForStaff(5, fetchMock)).pagination.total).toBe(12);
    });
  });

  describe('error cases', () => {
    it('passes on a 403', async () => {
      const fetchMock = fetchReturning(
        { error: { code: 'FORBIDDEN', message: 'Staff only' } },
        403,
      );
      await expect(fetchChatsWaitingForStaff(5, fetchMock)).rejects.toMatchObject({ status: 403 });
    });
  });
});
