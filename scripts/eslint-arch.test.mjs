// Tests for the architecture boundary rules in packages/config/eslint-arch.mjs (`pnpm lint:arch`).
// Each test lints a small source text with the ESLint Node API, as if it were the file at the
// given path; no file is written. Uses Vitest globals (see scripts/vitest.config.mjs).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import archConfig from '../packages/config/eslint-arch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: true, overrideConfig: archConfig });

/** The `no-restricted-imports` messages ESLint reports for `code` placed at `file`. */
async function violations(file, code) {
  const [result] = await eslint.lintText(code, { filePath: path.join(ROOT, file) });
  return result.messages.map((m) => `${m.ruleId}: ${m.message}`);
}

const COMPONENT = 'apps/web/src/components/brief-card.tsx';
const DATA_FILE = 'apps/web/src/lib/data/briefs.ts';

describe('eslint-arch', () => {
  describe('happy paths', () => {
    it.each([
      "import { briefs } from '@/mocks/briefs';",
      "import { briefs } from '../../mocks/briefs';",
    ])('lets the data-access layer import mock data: %s', async (code) => {
      expect(await violations(DATA_FILE, code)).toEqual([]);
    });

    it.each([
      "export const load = () => import('@/mocks/briefs');",
      "const { briefs } = require('../../mocks/briefs');",
    ])('lets the data-access layer load mock data dynamically: %s', async (code) => {
      expect(await violations(DATA_FILE, code)).toEqual([]);
    });

    it('lets a component import from the data-access layer', async () => {
      expect(await violations(COMPONENT, "import { getBriefs } from '@/lib/data/briefs';")).toEqual(
        [],
      );
    });

    it.each([
      "import { createAuthClient } from 'better-auth/react';",
      "import { twoFactorClient } from 'better-auth/client/plugins';",
    ])('lets apps/web/src import Better Auth client subpaths: %s', async (code) => {
      expect(await violations(COMPONENT, code)).toEqual([]);
    });

    it('lets contracts import zod and their own files', async () => {
      const code = "import { z } from 'zod';\nimport { formatBdt } from './money.js';";
      expect(await violations('packages/contracts/src/brief.ts', code)).toEqual([]);
    });

    it.each([
      "import { Hono } from 'hono';",
      "import { drizzle } from 'drizzle-orm/node-postgres';",
      "import { Pool } from 'pg';",
      "import { betterAuth } from 'better-auth';",
    ])('lets apps/api import server libraries: %s', async (code) => {
      expect(await violations('apps/api/src/app.ts', code)).toEqual([]);
    });
    it('lets apps/web/src/app/api import @alias/api', async () => {
      expect(
        await violations(
          'apps/web/src/app/api/[...path]/runtime.ts',
          "import { createApiApp } from '@alias/api';",
        ),
      ).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('lets fixture files in src/mocks import each other', async () => {
      const code = "import { client } from './clients';\nimport { x } from '@/mocks/shared';";
      expect(await violations('apps/web/src/mocks/briefs.ts', code)).toEqual([]);
    });

    it('allows a module whose name only contains "mocks"', async () => {
      expect(await violations(COMPONENT, "import { x } from '@/lib/mockspace';")).toEqual([]);
    });

    it('lets a contracts test import vitest', async () => {
      const code = "import { describe } from 'vitest';";
      expect(await violations('packages/contracts/src/money.test.ts', code)).toEqual([]);
    });

    it('also blocks a type-only import of mock data', async () => {
      const code = "import type { Brief } from '@/mocks/briefs';";
      expect(await violations(COMPONENT, code)).toHaveLength(1);
    });

    it('allows a dynamic import whose name only contains "mocks"', async () => {
      const code = "export const load = () => import('@/lib/mockspace');";
      expect(await violations(COMPONENT, code)).toEqual([]);
    });

    it('cannot check a dynamic import built from a template string (documented gap)', async () => {
      const code = 'export const load = (name: string) => import(`@/mocks/${name}`);';
      expect(await violations(COMPONENT, code)).toEqual([]);
    });

    it('lets config files outside src use Node built-ins', async () => {
      const code = "import path from 'node:path';\nimport fs from 'node:fs';";
      expect(await violations('apps/web/playwright.config.ts', code)).toEqual([]);
    });

    it.each([
      "import { cors } from 'hono/cors';",
      "import { OpenAPIHono } from '@hono/zod-openapi';",
      "import { drizzleAdapter } from 'better-auth/adapters/drizzle';",
      "import { pgTable } from 'drizzle-orm/pg-core';",
    ])('lets apps/api import server library subpaths: %s', async (code) => {
      expect(await violations('apps/api/src/modules/authn/http/routes.ts', code)).toEqual([]);
    });
  });

  describe('error cases', () => {
    it.each([
      "import { briefs } from '@/mocks/briefs';",
      "import { x } from '../mocks/x';",
      "import { briefs } from '../../mocks/briefs';",
      "export { briefs } from '@/mocks/briefs';",
    ])('blocks a component that imports mock data: %s', async (code) => {
      const messages = await violations(COMPONENT, code);
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain(
        'Only the data-access layer (src/lib/data) may import mock data',
      );
    });

    it.each([
      "export const load = () => import('@/mocks/x');",
      "const { x } = require('../mocks/x');",
      "export const load = () => import('../../mocks/briefs');",
    ])('blocks a component that loads mock data dynamically: %s', async (code) => {
      const messages = await violations(COMPONENT, code);
      expect(messages).toHaveLength(1);
      expect(messages[0]).toBe(
        'no-restricted-syntax: Only the data-access layer (src/lib/data) may import mock data. Call a function from @/lib/data instead.',
      );
    });

    it('blocks a page that imports mock data', async () => {
      const code = "import { clients } from '../../mocks/clients';";
      expect(await violations('apps/web/src/app/clients/page.tsx', code)).toHaveLength(1);
    });

    it.each([
      "import pg from 'pg';",
      "import { drizzle } from 'drizzle-orm/node-postgres';",
      "import { Hono } from 'hono';",
      "import { betterAuth } from 'better-auth';",
      "import { OpenAPIHono } from '@hono/zod-openapi';",
      "import { drizzleAdapter } from 'better-auth/adapters/drizzle';",
    ])('blocks a server library anywhere in apps/web (including src/app/api): %s', async (code) => {
      expect(await violations('apps/web/next.config.ts', code)).toHaveLength(1);
      expect(await violations(COMPONENT, code)).toHaveLength(1);
      expect(await violations(DATA_FILE, code)).toHaveLength(1);
      expect(await violations('apps/web/src/app/api/[...path]/route.ts', code)).toHaveLength(1);
    });

    it('blocks @alias/api outside apps/api and apps/web/src/app/api', async () => {
      const code = "import { createApiApp } from '@alias/api';";
      expect(await violations(COMPONENT, code)).toHaveLength(1);
      expect(await violations(DATA_FILE, code)).toHaveLength(1);
      expect(await violations('apps/web/next.config.ts', code)).toHaveLength(1);
      expect(await violations('scripts/check.mjs', code)).toHaveLength(1);
    });

    it.each([
      "import { Hono } from 'hono';",
      "import { drizzle } from 'drizzle-orm';",
      "import pg from 'pg';",
      "import { betterAuth } from 'better-auth';",
    ])('blocks a server library in other non-API files: %s', async (code) => {
      expect(await violations('scripts/check.mjs', code)).toHaveLength(1);
      expect(await violations('packages/config/helper.mjs', code)).toHaveLength(1);
    });

    it.each(["import fs from 'node:fs';", "import { exec } from 'child_process';"])(
      'blocks Node server built-ins in apps/web/src: %s',
      async (code) => {
        expect(await violations(COMPONENT, code)).toHaveLength(1);
        expect(await violations(DATA_FILE, code)).toHaveLength(1);
      },
    );

    it('blocks contracts from importing anything but zod', async () => {
      const messages = await violations(
        'packages/contracts/src/x.ts',
        "import React from 'react';",
      );
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('Zod-only');
    });
  });
});
