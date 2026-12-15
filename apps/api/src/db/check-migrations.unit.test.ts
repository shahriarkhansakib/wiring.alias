import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { verifyMigrationsFolder } from './check-migrations.js';
import { MIGRATIONS_FOLDER } from './migrate.js';

const tempDirs: string[] = [];

function createTempMigrationsDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alias-migrations-test-'));
  fs.mkdirSync(path.join(dir, 'meta'), { recursive: true });
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('verifyMigrationsFolder (db:check)', () => {
  describe('happy paths', () => {
    it('passes on the repository apps/api/drizzle folder', () => {
      const result = verifyMigrationsFolder(MIGRATIONS_FOLDER);
      expect(result.checkedEntries).toBeGreaterThanOrEqual(1);
    });

    it('passes when journal entries, SQL files and snapshots match', () => {
      const dir = createTempMigrationsDir();
      fs.writeFileSync(
        path.join(dir, 'meta', '_journal.json'),
        JSON.stringify({ entries: [{ idx: 0, tag: '0000_init' }] }),
      );
      fs.writeFileSync(path.join(dir, 'meta', '0000_snapshot.json'), '{}');
      fs.writeFileSync(path.join(dir, '0000_init.sql'), 'SELECT 1;');

      expect(verifyMigrationsFolder(dir)).toEqual({ checkedEntries: 1 });
    });
  });

  describe('edge cases', () => {
    it('ignores non-SQL files in the migrations folder', () => {
      const dir = createTempMigrationsDir();
      fs.writeFileSync(
        path.join(dir, 'meta', '_journal.json'),
        JSON.stringify({ entries: [{ idx: 0, tag: '0000_init' }] }),
      );
      fs.writeFileSync(path.join(dir, 'meta', '0000_snapshot.json'), '{}');
      fs.writeFileSync(path.join(dir, '0000_init.sql'), 'SELECT 1;');
      fs.writeFileSync(path.join(dir, 'README.md'), '# notes');

      expect(verifyMigrationsFolder(dir)).toEqual({ checkedEntries: 1 });
    });
  });

  describe('error cases', () => {
    it('fails when a migration SQL file listed in _journal.json is missing', () => {
      const dir = createTempMigrationsDir();
      fs.writeFileSync(
        path.join(dir, 'meta', '_journal.json'),
        JSON.stringify({ entries: [{ idx: 0, tag: '0000_missing' }] }),
      );
      fs.writeFileSync(path.join(dir, 'meta', '0000_snapshot.json'), '{}');

      expect(() => verifyMigrationsFolder(dir)).toThrow(
        'Missing migration SQL file "0000_missing.sql" listed in _journal.json',
      );
    });

    it('fails when an extra SQL file is not listed in _journal.json', () => {
      const dir = createTempMigrationsDir();
      fs.writeFileSync(
        path.join(dir, 'meta', '_journal.json'),
        JSON.stringify({ entries: [{ idx: 0, tag: '0000_init' }] }),
      );
      fs.writeFileSync(path.join(dir, 'meta', '0000_snapshot.json'), '{}');
      fs.writeFileSync(path.join(dir, '0000_init.sql'), 'SELECT 1;');
      fs.writeFileSync(path.join(dir, '0001_untracked.sql'), 'SELECT 2;');

      expect(() => verifyMigrationsFolder(dir)).toThrow(
        'Migration SQL file "0001_untracked.sql" is not listed in meta/_journal.json',
      );
    });

    it('fails when meta/_journal.json is missing', () => {
      const dir = createTempMigrationsDir();
      expect(() => verifyMigrationsFolder(dir)).toThrow(/Missing Drizzle journal/);
    });
  });
});
