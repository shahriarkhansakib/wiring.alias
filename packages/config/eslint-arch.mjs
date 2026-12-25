import tseslint from 'typescript-eslint';

/**
 * Architecture boundary rules, run by `pnpm lint:arch` (ESLint). This config holds ONLY
 * `no-restricted-imports` rules, plus `no-restricted-syntax` for mock data; all general linting and formatting is Biome's job.
 *
 * 1. packages/contracts/src imports only `zod` and its own files (its tests may import vitest).
 * 2. Server-only libraries (`hono`, `drizzle-orm`, `pg`, `better-auth`, etc.) may only be imported
 *    inside `apps/api`; `apps/web` and other packages cannot import them.
 * 3. `apps/web/src` also never imports Node built-ins that read files, start processes or open
 *    network connections: it runs in the browser too, and reads data through the API.
 * 4. No demo data in the app: nothing in `apps/web/src` may import from a `mocks` or `fixtures`
 *    folder or from the deleted demo store (`src/lib/data`), and no file may live in one. Test data
 *    comes from the test itself or from `pnpm db:seed:demo`.
 *
 * Rules match the import string, not the resolved file, so rule 4 catches the `@/mocks/…` alias
 * and relative paths (`../mocks/…`, `../../mocks/…`) alike, in static imports, `export … from`,
 * `import('…')` and `require('…')`. An import path built from a variable or a template string
 * (`import(\`@/mocks/${name}\`)`) cannot be checked statically; reviewers catch those.
 */

/** Server-only packages: database drivers, ORMs, HTTP servers, auth servers, mail, logging. */
const serverLibraryPattern = {
  regex:
    '^(?:pg|drizzle-orm|hono|@hono/[^/]+|better-auth(?!/react$|/client(?:/|$))|@better-auth/[^/]+|@scalar/[^/]+|@aws-sdk/[^/]+|nodemailer|pino)(?:/|$)',
  message:
    'Server libraries (hono, drizzle-orm, pg, better-auth, @aws-sdk, …) may only be imported inside apps/api.',
};

const apiPackagePattern = {
  regex: '^@alias/api(?:/|$)',
  message: '@alias/api may only be imported inside apps/api or apps/web/src/app/api.',
};

/** Node built-ins that touch the file system, other processes or the network. */
const nodeServerBuiltinPattern = {
  regex: '^(?:node:)?(?:fs|fs/promises|child_process|net|http|https|http2|dgram|dns|tls)$',
  message:
    'apps/web/src runs in the browser too: no file system, processes or network. Read data through the API.',
};

const DEMO_DATA_MESSAGE =
  'No demo data in the app: read real data through the API. Test data belongs in the test itself or in `pnpm db:seed:demo`.';

/** A `mocks` or `fixtures` folder, or the deleted demo store in `lib/data`. */
const DEMO_DATA_PATH = String.raw`(^|\/)(__)?(mocks|fixtures)(__)?(\/|$)|(^|\/)lib\/data(\/|$)`;

/** Any import path with such a folder: `@/mocks/briefs`, `../fixtures/x`, `@/lib/data/store`. */
const demoDataPattern = { regex: DEMO_DATA_PATH, message: DEMO_DATA_MESSAGE };

/**
 * The same check for what `no-restricted-imports` does not see: `import('…')` and `require('…')`
 * with a string literal. Paths built from variables or template strings cannot be checked.
 */
const demoDataDynamicImportSelectors = [
  {
    selector: `ImportExpression[source.value=/${DEMO_DATA_PATH}/]`,
    message: DEMO_DATA_MESSAGE,
  },
  {
    selector: `CallExpression[callee.name='require'][arguments.0.value=/${DEMO_DATA_PATH}/]`,
    message: DEMO_DATA_MESSAGE,
  },
];

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
    },
  },
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    ignores: ['apps/api/**', 'apps/web/src/app/api/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [apiPackagePattern, serverLibraryPattern] }],
    },
  },
  {
    // Source files only: tests may import vitest, and the package's config files run in Node.
    files: ['packages/contracts/src/**/*.{ts,tsx,js,mjs,cjs}'],
    ignores: ['packages/contracts/src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!zod(?:/|$)|\\.{1,2}/).+',
              message:
                'packages/contracts is pure Zod-only and cannot import frameworks or other libraries.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    ignores: ['apps/web/src/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [apiPackagePattern, serverLibraryPattern] }],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    ignores: ['apps/web/src/app/api/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            apiPackagePattern,
            serverLibraryPattern,
            nodeServerBuiltinPattern,
            demoDataPattern,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...demoDataDynamicImportSelectors],
    },
  },
  {
    files: ['apps/web/src/app/api/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [serverLibraryPattern, nodeServerBuiltinPattern, demoDataPattern] },
      ],
      'no-restricted-syntax': ['error', ...demoDataDynamicImportSelectors],
    },
  },
  {
    // Last, so it wins: the whole file is the violation, whatever it contains.
    files: [
      'apps/web/src/**/{mocks,fixtures,__mocks__,__fixtures__}/**',
      'apps/web/src/lib/data/**',
    ],
    rules: {
      'no-restricted-syntax': ['error', { selector: 'Program', message: DEMO_DATA_MESSAGE }],
    },
  },
];
