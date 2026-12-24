import tseslint from 'typescript-eslint';

/**
 * Architecture boundary rules, run by `pnpm lint:arch` (ESLint). This config holds ONLY
 * `no-restricted-imports` rules, plus `no-restricted-syntax` for dynamic `import()` and
 * `require()` of mock data; all general linting and formatting is Biome's job.
 *
 * 1. packages/contracts/src imports only `zod` and its own files (its tests may import vitest).
 * 2. Server-only libraries (`hono`, `drizzle-orm`, `pg`, `better-auth`, etc.) may only be imported
 *    inside `apps/api`; `apps/web` and other packages cannot import them.
 * 3. `apps/web/src` also never imports Node built-ins that read files, start processes or open
 *    network connections (the prototype has no backend).
 * 4. Only apps/web/src/lib/data (the data-access layer) may import the mock data in
 *    apps/web/src/mocks. Fixture files in src/mocks may import each other.
 *
 * Rules match the import string, not the resolved file, so rule 3 catches the `@/mocks/…` alias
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
    'apps/web/src runs in the browser too: no file system, processes or network. Read data through src/lib/data.',
};

const MOCKS_MESSAGE =
  'Only the data-access layer (src/lib/data) may import mock data. Call a function from @/lib/data instead.';

/** Any import path with a `mocks` segment: `@/mocks/briefs`, `../mocks/x`, `./mocks`. */
const mocksPattern = {
  regex: '(?:^|/)mocks(?:/|$)',
  message: MOCKS_MESSAGE,
};

/**
 * The same check for what `no-restricted-imports` does not see: `import('…')` and `require('…')`
 * with a string literal. Paths built from variables or template strings cannot be checked.
 */
const MOCKS_SELECTOR_REGEX = String.raw`/(^|\/)mocks(\/|$)/`;
const mocksDynamicImportSelectors = [
  {
    selector: `ImportExpression[source.value=${MOCKS_SELECTOR_REGEX}]`,
    message: MOCKS_MESSAGE,
  },
  {
    selector: `CallExpression[callee.name='require'][arguments.0.value=${MOCKS_SELECTOR_REGEX}]`,
    message: MOCKS_MESSAGE,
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
    ignores: ['apps/web/src/lib/data/**', 'apps/web/src/mocks/**', 'apps/web/src/app/api/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            apiPackagePattern,
            serverLibraryPattern,
            nodeServerBuiltinPattern,
            mocksPattern,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...mocksDynamicImportSelectors],
    },
  },
  {
    files: ['apps/web/src/app/api/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [serverLibraryPattern, nodeServerBuiltinPattern, mocksPattern] },
      ],
      'no-restricted-syntax': ['error', ...mocksDynamicImportSelectors],
    },
  },
  {
    files: [
      'apps/web/src/lib/data/**/*.{ts,tsx,js,jsx,mjs,cjs}',
      'apps/web/src/mocks/**/*.{ts,tsx,js,jsx,mjs,cjs}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [apiPackagePattern, serverLibraryPattern, nodeServerBuiltinPattern] },
      ],
    },
  },
];
