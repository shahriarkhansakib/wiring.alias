import {
  type BoardAsset,
  type BoardAssetKind,
  BoardAssetSchema,
  type BoardAssetTag,
  type BoardFolder,
  BoardFolderSchema,
  type BoardProject,
  BoardProjectSchema,
  type BoardTextFile,
  type CreativeBoardState,
  CreativeBoardStateSchema,
} from '@alias/contracts';
import { DemoError } from './errors';

export type {
  BoardAsset,
  BoardAssetKind,
  BoardAssetTag,
  BoardFolder,
  BoardProject,
  BoardTextFile,
  CreativeBoardState,
};

const STORAGE_PREFIX = 'alias-demo:v1:creative-board:';

export const BOARD_ASSET_PRESETS: readonly { label: string; imageSrc: string }[] = [
  { label: 'Custom Birthday Cake', imageSrc: '/demo/board/cake-product.jpg' },
  { label: 'Eid Cookie Gift Box', imageSrc: '/demo/board/cookie-box-product.jpg' },
  { label: 'Wedding Banquet Platter', imageSrc: '/demo/board/catering-product.jpg' },
  { label: 'Handloom Jamdani Saree', imageSrc: '/demo/board/saree-product.jpg' },
  { label: 'Pastel Bakery Backdrop', imageSrc: '/demo/board/bakery-bg.jpg' },
  { label: 'Marigold Holud Backdrop', imageSrc: '/demo/board/catering-bg.jpg' },
  { label: 'Artisanal Linen Backdrop', imageSrc: '/demo/board/textile-bg.jpg' },
  { label: 'Warm Marble Studio', imageSrc: '/demo/board/studio-bg.jpg' },
];

const DEFAULT_BOARDS: Record<string, () => CreativeBoardState> = {
  'org-kanchan-bake-house': () => ({
    products: [
      {
        id: 'board-product-1',
        kind: 'product',
        label: 'Custom Birthday Cake',
        imageSrc: '/demo/board/cake-product.jpg',
        tag: 'taken_from_brief',
      },
      {
        id: 'board-product-2',
        kind: 'product',
        label: 'Eid Cookie Gift Box',
        imageSrc: '/demo/board/cookie-box-product.jpg',
        tag: 'added_by_us',
      },
    ],
    backgrounds: [
      {
        id: 'board-bg-1',
        kind: 'background',
        label: 'Pastel Bakery Counter',
        imageSrc: '/demo/board/bakery-bg.jpg',
        tag: 'created_by_agents',
      },
      {
        id: 'board-bg-2',
        kind: 'background',
        label: 'Warm Marble Studio',
        imageSrc: '/demo/board/studio-bg.jpg',
        tag: 'added_by_us',
      },
    ],
    projects: [
      {
        id: 'board-project-1',
        name: 'Birthday Cake Launch',
        productId: 'board-product-1',
        backgroundId: 'board-bg-1',
        description: 'Custom cakes delivered across Dhanmondi from ৳1,500.',
      },
      {
        id: 'board-project-2',
        name: 'Eid Cookie Gift Box',
        productId: 'board-product-2',
        backgroundId: 'board-bg-2',
        description: 'Gift-wrapped Eid cookie boxes for family and friends.',
      },
    ],
    folders: [
      {
        id: 'board-folder-1',
        name: 'Eid Cookie Campaign',
        products: [
          {
            id: 'folder-product-1',
            kind: 'product',
            label: 'Eid Cookie Gift Box',
            imageSrc: '/demo/board/cookie-box-product.jpg',
            tag: 'added_by_us',
          },
        ],
        backgrounds: [
          {
            id: 'folder-bg-1',
            kind: 'background',
            label: 'Warm Marble Studio',
            imageSrc: '/demo/board/studio-bg.jpg',
            tag: 'added_by_us',
          },
        ],
        textFiles: [
          {
            id: 'folder-text-1',
            name: 'campaign-copy.txt',
            content: 'Handcrafted Eid cookie boxes delivered across Dhanmondi.',
          },
        ],
      },
      {
        id: 'board-folder-2',
        name: 'Birthday Cake Shoot',
        products: [
          {
            id: 'folder-product-2',
            kind: 'product',
            label: 'Custom Birthday Cake',
            imageSrc: '/demo/board/cake-product.jpg',
            tag: 'taken_from_brief',
          },
        ],
        backgrounds: [],
        textFiles: [],
      },
    ],
    selectedProjectId: 'board-project-1',
  }),
  'org-kanchan-catering': () => ({
    products: [
      {
        id: 'board-product-1',
        kind: 'product',
        label: 'Wedding Banquet Platter',
        imageSrc: '/demo/board/catering-product.jpg',
        tag: 'taken_from_brief',
      },
    ],
    backgrounds: [
      {
        id: 'board-bg-1',
        kind: 'background',
        label: 'Marigold Holud Backdrop',
        imageSrc: '/demo/board/catering-bg.jpg',
        tag: 'created_by_agents',
      },
      {
        id: 'board-bg-2',
        kind: 'background',
        label: 'Warm Marble Studio',
        imageSrc: '/demo/board/studio-bg.jpg',
        tag: 'added_by_us',
      },
    ],
    projects: [
      {
        id: 'board-project-1',
        name: 'Winter Wedding Buffet',
        productId: 'board-product-1',
        backgroundId: 'board-bg-1',
        description: 'Full-service wedding and holud catering across Dhaka.',
      },
    ],
    folders: [
      {
        id: 'board-folder-1',
        name: 'Holud Catering Kit',
        products: [
          {
            id: 'folder-product-1',
            kind: 'product',
            label: 'Wedding Banquet Platter',
            imageSrc: '/demo/board/catering-product.jpg',
            tag: 'taken_from_brief',
          },
        ],
        backgrounds: [
          {
            id: 'folder-bg-1',
            kind: 'background',
            label: 'Marigold Holud Backdrop',
            imageSrc: '/demo/board/catering-bg.jpg',
            tag: 'created_by_agents',
          },
        ],
        textFiles: [],
      },
    ],
    selectedProjectId: 'board-project-1',
  }),
  'org-shapla-weaves': () => ({
    products: [
      {
        id: 'board-product-1',
        kind: 'product',
        label: 'Handloom Jamdani Saree',
        imageSrc: '/demo/board/saree-product.jpg',
        tag: 'taken_from_brief',
      },
    ],
    backgrounds: [
      {
        id: 'board-bg-1',
        kind: 'background',
        label: 'Artisanal Linen Backdrop',
        imageSrc: '/demo/board/textile-bg.jpg',
        tag: 'created_by_agents',
      },
      {
        id: 'board-bg-2',
        kind: 'background',
        label: 'Warm Marble Studio',
        imageSrc: '/demo/board/studio-bg.jpg',
        tag: 'added_by_us',
      },
    ],
    projects: [
      {
        id: 'board-project-1',
        name: 'Jamdani Festive Edit',
        productId: 'board-product-1',
        backgroundId: 'board-bg-1',
        description: 'Handwoven cream and gold jamdani sarees from Narayanganj.',
      },
    ],
    folders: [
      {
        id: 'board-folder-1',
        name: 'Jamdani Lookbook',
        products: [
          {
            id: 'folder-product-1',
            kind: 'product',
            label: 'Handloom Jamdani Saree',
            imageSrc: '/demo/board/saree-product.jpg',
            tag: 'taken_from_brief',
          },
        ],
        backgrounds: [
          {
            id: 'folder-bg-1',
            kind: 'background',
            label: 'Artisanal Linen Backdrop',
            imageSrc: '/demo/board/textile-bg.jpg',
            tag: 'created_by_agents',
          },
        ],
        textFiles: [],
      },
    ],
    selectedProjectId: 'board-project-1',
  }),
};

function defaultBoardState(organisationId: string): CreativeBoardState {
  const factory = DEFAULT_BOARDS[organisationId];
  if (factory) return factory();
  return {
    products: [
      {
        id: 'board-product-1',
        kind: 'product',
        label: 'Custom Birthday Cake',
        imageSrc: '/demo/board/cake-product.jpg',
        tag: 'taken_from_brief',
      },
    ],
    backgrounds: [
      {
        id: 'board-bg-1',
        kind: 'background',
        label: 'Warm Marble Studio',
        imageSrc: '/demo/board/studio-bg.jpg',
        tag: 'added_by_us',
      },
    ],
    projects: [],
    folders: [],
    selectedProjectId: null,
  };
}

function storageKey(organisationId: string): string {
  return `${STORAGE_PREFIX}${organisationId}`;
}

function readBoard(organisationId: string): CreativeBoardState {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(organisationId));
    if (!raw) return defaultBoardState(organisationId);
    const parsed = CreativeBoardStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : defaultBoardState(organisationId);
  } catch {
    return defaultBoardState(organisationId);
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

export function deleteBoardAsset(
  organisationId: string,
  kind: BoardAssetKind,
  assetId: string,
): CreativeBoardState {
  const board = readBoard(organisationId);
  const collection = kind === 'product' ? board.products : board.backgrounds;
  if (!collection.some((item) => item.id === assetId)) {
    throw new DemoError('not_found', `Asset "${assetId}" was not found.`);
  }
  const nextProducts =
    kind === 'product' ? board.products.filter((item) => item.id !== assetId) : board.products;
  const nextBackgrounds =
    kind === 'background'
      ? board.backgrounds.filter((item) => item.id !== assetId)
      : board.backgrounds;
  const nextProjects = board.projects.filter((project) =>
    kind === 'product' ? project.productId !== assetId : project.backgroundId !== assetId,
  );
  const selectedStillExists = nextProjects.some(
    (project) => project.id === board.selectedProjectId,
  );
  const next: CreativeBoardState = {
    ...board,
    products: nextProducts,
    backgrounds: nextBackgrounds,
    projects: nextProjects,
    selectedProjectId: selectedStillExists ? board.selectedProjectId : null,
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

function validateProjectFields(
  board: CreativeBoardState,
  input: { name: string; productId: string; backgroundId: string; description: string },
  id: string,
): BoardProject {
  if (!board.products.some((item) => item.id === input.productId)) {
    throw new DemoError('not_found', `Product "${input.productId}" was not found.`);
  }
  if (!board.backgrounds.some((item) => item.id === input.backgroundId)) {
    throw new DemoError('not_found', `Background "${input.backgroundId}" was not found.`);
  }
  const candidate = BoardProjectSchema.safeParse({
    id,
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
  return candidate.data;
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
  const project = validateProjectFields(board, input, nextBoardId('board-project', board.projects));
  const next: CreativeBoardState = {
    ...board,
    projects: [...board.projects, project],
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function updateBoardProject(
  organisationId: string,
  input: {
    projectId: string;
    name: string;
    productId: string;
    backgroundId: string;
    description: string;
  },
): CreativeBoardState {
  const board = readBoard(organisationId);
  if (!board.projects.some((project) => project.id === input.projectId)) {
    throw new DemoError('not_found', `Project "${input.projectId}" was not found.`);
  }
  const updated = validateProjectFields(board, input, input.projectId);
  const next: CreativeBoardState = {
    ...board,
    projects: board.projects.map((project) => (project.id === input.projectId ? updated : project)),
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

function reorderById<T extends { id: string }>(
  items: readonly T[],
  fromId: string,
  toId: string,
  entityLabel: string,
): T[] {
  const fromIndex = items.findIndex((item) => item.id === fromId);
  if (fromIndex === -1) {
    throw new DemoError('not_found', `${entityLabel} "${fromId}" was not found.`);
  }
  const toIndex = items.findIndex((item) => item.id === toId);
  if (toIndex === -1) {
    throw new DemoError('not_found', `${entityLabel} "${toId}" was not found.`);
  }
  if (fromIndex === toIndex) return [...items];

  const reordered = [...items];
  const [moved] = reordered.splice(fromIndex, 1);
  if (moved) {
    reordered.splice(toIndex, 0, moved);
  }
  return reordered;
}

export function reorderBoardProjects(
  organisationId: string,
  fromProjectId: string,
  toProjectId: string,
): CreativeBoardState {
  const board = readBoard(organisationId);
  const reordered = reorderById(board.projects, fromProjectId, toProjectId, 'Idea');
  const next: CreativeBoardState = { ...board, projects: reordered };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function createBoardFolder(organisationId: string, name: string): CreativeBoardState {
  const board = readBoard(organisationId);
  const candidate = BoardFolderSchema.safeParse({
    id: nextBoardId('board-folder', board.folders),
    name: name.trim(),
    products: [],
    backgrounds: [],
    textFiles: [],
  });
  if (!candidate.success) {
    throw new DemoError(
      'invalid_input',
      candidate.error.issues[0]?.message ?? 'Enter a project name.',
    );
  }
  const next: CreativeBoardState = {
    ...board,
    folders: [...board.folders, candidate.data],
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function renameBoardFolder(
  organisationId: string,
  folderId: string,
  name: string,
): CreativeBoardState {
  const board = readBoard(organisationId);
  const existing = board.folders.find((folder) => folder.id === folderId);
  if (!existing) {
    throw new DemoError('not_found', `Project "${folderId}" was not found.`);
  }
  const candidate = BoardFolderSchema.safeParse({
    ...existing,
    name: name.trim(),
  });
  if (!candidate.success) {
    throw new DemoError(
      'invalid_input',
      candidate.error.issues[0]?.message ?? 'Enter a project name.',
    );
  }
  const next: CreativeBoardState = {
    ...board,
    folders: board.folders.map((folder) => (folder.id === folderId ? candidate.data : folder)),
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function deleteBoardFolder(organisationId: string, folderId: string): CreativeBoardState {
  const board = readBoard(organisationId);
  if (!board.folders.some((folder) => folder.id === folderId)) {
    throw new DemoError('not_found', `Project "${folderId}" was not found.`);
  }
  const next: CreativeBoardState = {
    ...board,
    folders: board.folders.filter((folder) => folder.id !== folderId),
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function reorderBoardFolders(
  organisationId: string,
  fromFolderId: string,
  toFolderId: string,
): CreativeBoardState {
  const board = readBoard(organisationId);
  const reordered = reorderById(board.folders, fromFolderId, toFolderId, 'Project');
  const next: CreativeBoardState = { ...board, folders: reordered };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function saveBoardFolderContents(
  organisationId: string,
  input: {
    folderId: string;
    name?: string;
    products: BoardAsset[];
    backgrounds: BoardAsset[];
    textFiles: BoardTextFile[];
  },
): CreativeBoardState {
  const board = readBoard(organisationId);
  const existing = board.folders.find((folder) => folder.id === input.folderId);
  if (!existing) {
    throw new DemoError('not_found', `Project "${input.folderId}" was not found.`);
  }
  const candidate = BoardFolderSchema.safeParse({
    id: existing.id,
    name: (input.name ?? existing.name).trim(),
    products: input.products,
    backgrounds: input.backgrounds,
    textFiles: input.textFiles.map((file) => ({
      ...file,
      name: file.name.trim(),
    })),
  });
  if (!candidate.success) {
    throw new DemoError(
      'invalid_input',
      candidate.error.issues[0]?.message ?? 'Invalid project contents.',
    );
  }
  const next: CreativeBoardState = {
    ...board,
    folders: board.folders.map((folder) =>
      folder.id === input.folderId ? candidate.data : folder,
    ),
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function selectFinalProject(organisationId: string, projectId: string): CreativeBoardState {
  const board = readBoard(organisationId);
  if (!board.projects.some((project) => project.id === projectId)) {
    throw new DemoError('not_found', `Project "${projectId}" was not found.`);
  }
  const next: CreativeBoardState = { ...board, selectedProjectId: projectId };
  writeBoard(organisationId, next);
  return structuredClone(next);
}

export function deleteBoardProject(organisationId: string, projectId: string): CreativeBoardState {
  const board = readBoard(organisationId);
  if (!board.projects.some((project) => project.id === projectId)) {
    throw new DemoError('not_found', `Project "${projectId}" was not found.`);
  }
  const next: CreativeBoardState = {
    ...board,
    projects: board.projects.filter((project) => project.id !== projectId),
    selectedProjectId: board.selectedProjectId === projectId ? null : board.selectedProjectId,
  };
  writeBoard(organisationId, next);
  return structuredClone(next);
}
