import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addBoardAsset,
  addBoardProject,
  BOARD_ASSET_PRESETS,
  deleteBoardProject,
  getCreativeBoard,
} from './creative-board';
import { createMemoryStorage } from './test-support';

const ORG = 'org-kanchan-bake-house';

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

describe('creative-board', () => {
  describe('happy paths', () => {
    it('loads default products and backgrounds and adds new assets with tags', () => {
      const initial = getCreativeBoard(ORG);
      expect(initial.products.length).toBeGreaterThanOrEqual(1);
      expect(initial.backgrounds.length).toBeGreaterThanOrEqual(1);
      expect(initial.projects).toEqual([]);

      const afterProduct = addBoardAsset(ORG, {
        kind: 'product',
        label: 'Saree Collection',
        imageSrc: BOARD_ASSET_PRESETS[4]?.imageSrc ?? '/demo/shapla-saree-feed.svg',
        tag: 'created_by_agents',
      });
      expect(afterProduct.products.at(-1)).toMatchObject({
        label: 'Saree Collection',
        tag: 'created_by_agents',
      });

      const afterBg = addBoardAsset(ORG, {
        kind: 'background',
        label: 'Studio Silk',
        imageSrc: BOARD_ASSET_PRESETS[5]?.imageSrc ?? '/demo/shapla-scarf-story.svg',
        tag: 'added_by_us',
      });
      expect(afterBg.backgrounds.at(-1)).toMatchObject({
        label: 'Studio Silk',
        tag: 'added_by_us',
      });
    });

    it('adds projects in serial creation order (first created leftmost) and deletes by id', () => {
      const board = getCreativeBoard(ORG);
      const productId = board.products[0]?.id ?? '';
      const backgroundId = board.backgrounds[0]?.id ?? '';

      addBoardProject(ORG, {
        name: 'First Idea',
        productId,
        backgroundId,
        description: 'Warm cake focus',
      });
      const withTwo = addBoardProject(ORG, {
        name: 'Second Idea',
        productId,
        backgroundId,
        description: 'Eid gift box',
      });

      expect(withTwo.projects.map((p) => p.name)).toEqual(['First Idea', 'Second Idea']);

      const afterDelete = deleteBoardProject(ORG, withTwo.projects[0]?.id ?? '');
      expect(afterDelete.projects.map((p) => p.name)).toEqual(['Second Idea']);
    });
  });

  describe('edge cases', () => {
    it('accepts Bangla/Unicode project names and falls back safely on corrupted localStorage', () => {
      localStorage.setItem(`alias-demo:v1:creative-board:${ORG}`, '{bad-json');
      const fallback = getCreativeBoard(ORG);
      expect(fallback.products.length).toBeGreaterThanOrEqual(1);

      const updated = addBoardProject(ORG, {
        name: 'ঈদ ক্যাম্পেইন আইডিয়া',
        productId: fallback.products[0]?.id ?? '',
        backgroundId: fallback.backgrounds[0]?.id ?? '',
        description: 'ধানমন্ডি ডেলিভারি',
      });
      expect(updated.projects[0]?.name).toBe('ঈদ ক্যাম্পেইন আইডিয়া');
    });
  });

  describe('error cases', () => {
    it('rejects blank asset label or blank project name with invalid_input', () => {
      const board = getCreativeBoard(ORG);
      expect(() =>
        addBoardAsset(ORG, {
          kind: 'product',
          label: '   ',
          imageSrc: '/demo/kanchan-custom-cake-feed.svg',
          tag: 'added_by_us',
        }),
      ).toThrowError(/Must not be blank/i);

      expect(() =>
        addBoardProject(ORG, {
          name: '   ',
          productId: board.products[0]?.id ?? '',
          backgroundId: board.backgrounds[0]?.id ?? '',
          description: '',
        }),
      ).toThrowError();
    });

    it('rejects missing productId, backgroundId, or projectId with not_found', () => {
      const board = getCreativeBoard(ORG);
      expect(() =>
        addBoardProject(ORG, {
          name: 'Test',
          productId: 'missing-product',
          backgroundId: board.backgrounds[0]?.id ?? '',
          description: '',
        }),
      ).toThrowError(/not found/i);

      expect(() => deleteBoardProject(ORG, 'missing-project')).toThrowError(/not found/i);
    });
  });
});
