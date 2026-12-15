import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { roles } from '../db/schema.js';
import { loadEnv } from '../shared/env.js';
import { openTestDatabase } from './database.js';

describe('database migrations and mandatory seeds against PostgreSQL', () => {
  const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
  const testDb = openTestDatabase(env);

  afterAll(async () => {
    await testDb.close();
  });

  describe('happy paths', () => {
    it('runs migrations from an empty database and seeds system roles', async () => {
      const database = createDatabase(env.databaseUrl, { queryTimeouts: 'none' });
      try {
        await database.pool.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
        await database.pool.query('DROP SCHEMA IF EXISTS public CASCADE');
        await database.pool.query('CREATE SCHEMA public');
      } finally {
        await database.close();
      }

      await runMigrations(env.databaseUrl);

      const seededRoles = await testDb.db.select().from(roles);
      expect(seededRoles.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('edge cases', () => {
    it('is a no-op when run again on an already-migrated database', async () => {
      const before = await testDb.db.select().from(roles);
      await runMigrations(env.databaseUrl);
      const after = await testDb.db.select().from(roles);

      expect(after).toHaveLength(before.length);
    });
  });

  describe('error cases', () => {
    it('fails when a migration file is missing from the folder', async () => {
      const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alias-missing-mig-'));
      fs.mkdirSync(path.join(emptyDir, 'meta'), { recursive: true });
      fs.writeFileSync(
        path.join(emptyDir, 'meta', '_journal.json'),
        JSON.stringify({ entries: [{ idx: 0, when: 1, tag: '0000_missing', breakpoints: true }] }),
      );

      try {
        await expect(migrate(testDb.db, { migrationsFolder: emptyDir })).rejects.toThrow();
      } finally {
        fs.rmSync(emptyDir, { recursive: true, force: true });
      }
    });
  });
});
