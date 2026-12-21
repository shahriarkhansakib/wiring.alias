import type { CreativeBoardResponse, CreativeSetDto } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  answeredCreativeChangeRequest,
  approveCreativeSet,
  CreativesApiError,
  createBoardAsset,
  createBoardFolder,
  fetchCreativeBoard,
  fetchCreativeSets,
  generateCreativeSet,
  isCreativeSetInternallyApproved,
  latestCreativeSet,
  requestCreativeSetChanges,
  saveBoardFolderContents,
} from './creatives-api';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const CAMP_ID = '22222222-2222-4222-8222-222222222222';
const SET_1_ID = '33333333-3333-4333-8333-333333333333';
const SET_2_ID = '44444444-4444-4444-8444-444444444444';
const ITEM_ID = '55555555-5555-4555-8555-555555555555';
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOLDER_ID = '66666666-6666-4666-8666-666666666666';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeSet(overrides: Partial<CreativeSetDto> = {}): CreativeSetDto {
  return {
    id: SET_1_ID,
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: 'staff_review',
    approvals: [],
    creatives: [
      {
        id: ITEM_ID,
        placement: 'feed',
        imageSrc: '/demo/kanchan-custom-cake-feed.svg',
        imageAlt: 'Cake illustration',
        primaryText: 'Fresh cakes daily',
        headline: 'Custom cakes',
        callToAction: 'send_message',
        textAlign: 'left',
        scrim: false,
        position: 0,
        variantIndex: 0,
      },
    ],
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

const emptyBoard: CreativeBoardResponse = {
  products: [],
  backgrounds: [],
  ideas: [],
  folders: [],
  selectedIdeaId: null,
};

describe('creatives-api', () => {
  describe('happy paths', () => {
    it('fetches, generates, approves, and requests changes on creative sets', async () => {
      const v1 = makeSet();
      const v1Changed = makeSet({
        status: 'changes_requested',
        approvals: [
          {
            id: '77777777-7777-4777-8777-777777777777',
            side: 'client',
            decision: 'changes_requested',
            decidedById: USER_ID,
            comment: 'Shorten headline',
            createdAt: '2026-12-20T11:00:00.000Z',
          },
        ],
      });
      const v2 = makeSet({ id: SET_2_ID, version: 2 });

      const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
        const href = String(url);
        if (init?.method === 'POST' && href.endsWith('/creative-sets/generate')) {
          return jsonResponse({ creativeSet: v1 }, 201);
        }
        if (init?.method === 'POST' && href.endsWith('/approve')) {
          return jsonResponse({ creativeSet: { ...v1, status: 'client_review' } });
        }
        if (init?.method === 'POST' && href.endsWith('/request-changes')) {
          return jsonResponse({ creativeSet: v1Changed, nextVersion: v2 });
        }
        return jsonResponse({ items: [v1Changed, v2], total: 2 });
      });

      expect((await generateCreativeSet(ORG_ID, CAMP_ID, fetchMock)).creativeSet.version).toBe(1);
      expect(
        (await approveCreativeSet(ORG_ID, CAMP_ID, SET_1_ID, fetchMock)).creativeSet.status,
      ).toBe('client_review');
      expect(
        (await requestCreativeSetChanges(ORG_ID, CAMP_ID, SET_1_ID, 'Shorten headline', fetchMock))
          .nextVersion.version,
      ).toBe(2);

      const list = await fetchCreativeSets(ORG_ID, CAMP_ID, fetchMock);
      expect(latestCreativeSet(list.items)?.version).toBe(2);
      expect(answeredCreativeChangeRequest(list.items, v2)).toBe('Shorten headline');
    });

    it('reads and updates the staff creative board', async () => {
      const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(emptyBoard));

      expect(await fetchCreativeBoard(ORG_ID, fetchMock)).toEqual(emptyBoard);
      expect(
        await createBoardAsset(
          ORG_ID,
          {
            kind: 'product',
            label: 'Cake',
            imageSrc: '/demo/board/cake-product.jpg',
            tag: 'added_by_us',
          },
          fetchMock,
        ),
      ).toEqual(emptyBoard);
      expect(await createBoardFolder(ORG_ID, 'Eid Assets', fetchMock)).toEqual(emptyBoard);
      expect(
        await saveBoardFolderContents(
          ORG_ID,
          FOLDER_ID,
          { products: [], backgrounds: [], textFiles: [{ name: 'notes.txt', content: 'ঈদ' }] },
          fetchMock,
        ),
      ).toEqual(emptyBoard);
    });
  });

  describe('edge cases', () => {
    it('handles empty version list and internal approval detection', () => {
      expect(latestCreativeSet([])).toBeNull();
      expect(answeredCreativeChangeRequest([], makeSet({ version: 1 }))).toBeNull();
      expect(isCreativeSetInternallyApproved(makeSet())).toBe(false);
      expect(
        isCreativeSetInternallyApproved(
          makeSet({
            approvals: [
              {
                id: '88888888-8888-4888-8888-888888888888',
                side: 'staff',
                decision: 'internal_approved',
                decidedById: USER_ID,
                comment: null,
                createdAt: '2026-12-20T10:05:00.000Z',
              },
            ],
          }),
        ),
      ).toBe(true);
    });
  });

  describe('error cases', () => {
    it('throws CreativesApiError on API errors and rejects unsafe imageSrc or blank comment', async () => {
      const fetchMock = vi.fn<typeof fetch>(async () =>
        jsonResponse({ error: { code: 'FORBIDDEN', message: 'Staff only' } }, 403),
      );
      await expect(fetchCreativeBoard(ORG_ID, fetchMock)).rejects.toThrow(CreativesApiError);
      await expect(
        createBoardAsset(
          ORG_ID,
          { kind: 'product', label: 'Bad', imageSrc: 'javascript:alert(1)', tag: 'added_by_us' },
          fetchMock,
        ),
      ).rejects.toThrow();
      await expect(
        requestCreativeSetChanges(ORG_ID, CAMP_ID, SET_1_ID, '   ', fetchMock),
      ).rejects.toThrow();
    });
  });
});
