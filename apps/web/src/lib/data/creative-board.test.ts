import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addBoardAsset,
  addBoardProject,
  BOARD_ASSET_PRESETS,
  deleteBoardAsset,
  deleteBoardProject,
  getCreativeBoard,
  reorderBoardProjects,
  selectFinalProject,
  updateBoardProject,
} from './creative-board';
import { createMemoryStorage } from './test-support';

const ORG = 'org-kanchan-bake-house';

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

describe('creative-board', () => {
  describe('happy paths', () => {
    it('loads campaign-specific stock images and projects, and adds new assets with tags', () => {
      const bakeHouse = getCreativeBoard(ORG);
      expect(bakeHouse.products.every((p) => p.imageSrc.startsWith('/demo/board/'))).toBe(true);
      expect(bakeHouse.projects).toHaveLength(2);
      expect(bakeHouse.selectedProjectId).toBe(bakeHouse.projects[0]?.id);

      const catering = getCreativeBoard('org-kanchan-catering');
      expect(catering.products[0]?.imageSrc).toBe('/demo/board/catering-product.jpg');

      const shapla = getCreativeBoard('org-shapla-weaves');
      expect(shapla.products[0]?.imageSrc).toBe('/demo/board/saree-product.jpg');

      const afterProduct = addBoardAsset(ORG, {
        kind: 'product',
        label: 'Saree Collection',
        imageSrc: BOARD_ASSET_PRESETS[3]?.imageSrc ?? '/demo/board/saree-product.jpg',
        tag: 'created_by_agents',
      });
      expect(afterProduct.products.at(-1)).toMatchObject({
        label: 'Saree Collection',
        tag: 'created_by_agents',
      });
    });

    it('adds, selects as final ad, edits, reorders, and deletes projects', () => {
      const board = getCreativeBoard(ORG);
      const productId = board.products[0]?.id ?? '';
      const backgroundId = board.backgrounds[0]?.id ?? '';

      const withThird = addBoardProject(ORG, {
        name: 'Third Idea',
        productId,
        backgroundId,
        description: 'Warm cake focus',
      });
      const thirdId = withThird.projects.at(-1)?.id ?? '';
      expect(withThird.projects.map((p) => p.name)).toEqual([
        'Birthday Cake Launch',
        'Eid Cookie Gift Box',
        'Third Idea',
      ]);

      const selected = selectFinalProject(ORG, thirdId);
      expect(selected.selectedProjectId).toBe(thirdId);

      const edited = updateBoardProject(ORG, {
        projectId: thirdId,
        name: 'Edited Third Idea',
        productId,
        backgroundId,
        description: 'Updated description',
      });
      expect(edited.projects.find((p) => p.id === thirdId)?.name).toBe('Edited Third Idea');

      const reordered = reorderBoardProjects(ORG, thirdId, board.projects[0]?.id ?? '');
      expect(reordered.projects[0]?.id).toBe(thirdId);

      const afterDelete = deleteBoardProject(ORG, thirdId);
      expect(afterDelete.projects.some((p) => p.id === thirdId)).toBe(false);
      expect(afterDelete.selectedProjectId).toBeNull();
    });

    it('deletes product and background assets and cleans up dependent projects', () => {
      const board = getCreativeBoard(ORG);
      const firstProductId = board.products[0]?.id ?? '';
      const firstBgId = board.backgrounds[0]?.id ?? '';

      const afterProductDelete = deleteBoardAsset(ORG, 'product', firstProductId);
      expect(afterProductDelete.products.some((p) => p.id === firstProductId)).toBe(false);
      expect(afterProductDelete.projects.some((p) => p.productId === firstProductId)).toBe(false);
      expect(afterProductDelete.selectedProjectId).toBeNull();

      const afterBgDelete = deleteBoardAsset(ORG, 'background', firstBgId);
      expect(afterBgDelete.backgrounds.some((b) => b.id === firstBgId)).toBe(false);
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
      expect(updated.projects.at(-1)?.name).toBe('ঈদ ক্যাম্পেইন আইডিয়া');
    });
  });

  describe('error cases', () => {
    it('rejects blank asset label or blank project name with invalid_input', () => {
      const board = getCreativeBoard(ORG);
      expect(() =>
        addBoardAsset(ORG, {
          kind: 'product',
          label: '   ',
          imageSrc: '/demo/board/cake-product.jpg',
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

      expect(() => selectFinalProject(ORG, 'missing-project')).toThrowError(/not found/i);
      expect(() => reorderBoardProjects(ORG, 'missing-a', 'missing-b')).toThrowError(/not found/i);
      expect(() => deleteBoardAsset(ORG, 'product', 'missing-asset')).toThrowError(/not found/i);
      expect(() => deleteBoardProject(ORG, 'missing-project')).toThrowError(/not found/i);
    });
  });
});
