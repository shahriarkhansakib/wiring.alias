import {
  type BoardAsset,
  type BoardAssetKind,
  BoardAssetSchema,
  type BoardAssetTag,
  type BoardProject,
  BoardProjectSchema,
  type CreativeBoardState,
  CreativeBoardStateSchema,
} from '@alias/contracts';
import { DemoError } from './errors';

export type { BoardAsset, BoardAssetKind, BoardAssetTag, BoardProject, CreativeBoardState };

const STORAGE_PREFIX = 'alias-demo:v1:creative-board:';

export const BOARD_ASSET_PRESETS: readonly { label: string; imageSrc: string }[] = [
  { label: 'Custom Birthday Cake (Feed)', imageSrc: '/demo/kanchan-custom-cake-feed.svg' },
  { label: 'Eid Cookie Gift Box (Feed)', imageSrc: '/demo/kanchan-cookie-box-feed.svg' },
  { label: 'Custom Birthday Cake (Story)', imageSrc: '/demo/kanchan-custom-cake-story.svg' },
  { label: 'Eid Cookie Gift Box (Story)', imageSrc: '/demo/kanchan-cookie-box-story.svg' },
  { label: 'Handloom Saree (Feed)', imageSrc: '/demo/shapla-saree-feed.svg' },
  { label: 'Woven Scarf (Story)', imageSrc: '/demo/shapla-scarf-story.svg' },
];

function defaultBoardState(): CreativeBoardState {
  return {
    products: [
      {
        id: 'board-product-1',
        kind: 'product',
        label: 'Custom Birthday Cake',
        imageSrc: '/demo/kanchan-custom-cake-feed.svg',
        tag: 'taken_from_brief',
      },
      {
        id: 'board-product-2',
        kind: 'product',
        label: 'Eid Cookie Box',
        imageSrc: '/demo/kanchan-cookie-box-feed.svg',
        tag: 'added_by_us',
      },
    ],
    backgrounds: [
      {
        id: 'board-bg-1',
        kind: 'background',
        label: 'Festive Pink Backdrop',
        imageSrc: '/demo/kanchan-custom-cake-story.svg',
        tag: 'created_by_agents',
      },
      {
        id: 'board-bg-2',
        kind: 'background',
        label: 'Warm Gift Studio',
        imageSrc: '/demo/kanchan-cookie-box-story.svg',
        tag: 'added_by_us',
      },
    ],
    projects: [],
  };
}

function storageKey(organisationId: string): string {
  return `${STORAGE_PREFIX}${organisationId}`;
}

function readBoard(organisationId: string): CreativeBoardState {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(organisationId));
    if (!raw) return defaultBoardState();
    const parsed = CreativeBoardStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : defaultBoardState();
  } catch {
    return defaultBoardState();
  }
}

function writeBoard(organisationId: string, board: CreativeBoardState): void {
  try {
    globalThis.localStorage?.setItem(storageKey(organisationId), JSON.stringify(board));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

function nextBoardId(prefix: string, items: readonly { id: string }[]): string {
  const taken = new Set(items.map((item) => item.id));
  let n = items.length + 1;
  while (taken.has(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

export function getCreativeBoard(organisationId: string): CreativeBoardState {
  return structuredClone(readBoard(organisationId));
}

export function addBoardAsset(
  organisationId: string,
  input: {
    kind: BoardAssetKind;
    label: string;
    imageSrc: string;
    tag: BoardAssetTag;
  },
): CreativeBoardState {
  const board = readBoard(organisationId);
  const collection = input.kind === 'product' ? board.products : board.backgrounds;
  const candidate = BoardAssetSchema.safeParse({
    id: nextBoardId(`board-${input.kind}`, collection),
    kind: input.kind,
    label: input.label.trim(),
    imageSrc: input.imageSrc,
    tag: input.tag,
  });
  if (!candidate.success) {
    throw new DemoError(
      'invalid_input',
      candidate.error.issues[0]?.message ?? 'Invalid asset details.',
    );
  }
  const next: CreativeBoardState =
    input.kind === 'product'
      ? { ...board, products: [...board.products, candidate.data] }
      : { ...board, backgrounds: [...board.backgrounds, candidate.data] };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function addBoardProject(
  organisationId: string,
  input: {
    name: string;
    productId: string;
    backgroundId: string;
    description: string;
  },
): CreativeBoardState {
  const board = readBoard(organisationId);
  const productExists = board.products.some((item) => item.id === input.productId);
  if (!productExists) {
    throw new DemoError('not_found', `Product "${input.productId}" was not found.`);
  }
  const backgroundExists = board.backgrounds.some((item) => item.id === input.backgroundId);
  if (!backgroundExists) {
    throw new DemoError('not_found', `Background "${input.backgroundId}" was not found.`);
  }
  const candidate = BoardProjectSchema.safeParse({
    id: nextBoardId('board-project', board.projects),
    name: input.name.trim(),
    productId: input.productId,
    backgroundId: input.backgroundId,
    description: input.description.trim(),
  });
  if (!candidate.success) {
    throw new DemoError(
      'invalid_input',
      candidate.error.issues[0]?.message ?? 'Enter a project name.',
    );
  }
  const next: CreativeBoardState = {
    ...board,
    projects: [...board.projects, candidate.data],
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function deleteBoardProject(organisationId: string, projectId: string): CreativeBoardState {
  const board = readBoard(organisationId);
  const exists = board.projects.some((project) => project.id === projectId);
  if (!exists) {
    throw new DemoError('not_found', `Project "${projectId}" was not found.`);
  }
  const next: CreativeBoardState = {
    ...board,
    projects: board.projects.filter((project) => project.id !== projectId),
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}
