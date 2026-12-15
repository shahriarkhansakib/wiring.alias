import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIGRATIONS_FOLDER } from './migrate.js';

interface JournalEntry {
  idx: number;
  tag: string;
}

interface JournalFile {
  entries?: JournalEntry[];
}

/**
 * Verifies that every entry in `meta/_journal.json` has a matching `.sql` file and snapshot, and
 * that no `.sql` file in `migrationsFolder` is missing from the journal.
 */
export function verifyMigrationsFolder(migrationsFolder: string): { checkedEntries: number } {
  const journalPath = path.join(migrationsFolder, 'meta', '_journal.json');
  if (!fs.existsSync(journalPath)) {
    throw new Error(`Missing Drizzle journal at ${journalPath}`);
  }

  const parsed = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as JournalFile;
  const entries = parsed.entries ?? [];
  if (entries.length === 0) {
    throw new Error(`Drizzle journal at ${journalPath} has no migration entries`);
  }

  const expectedSqlFiles = new Set<string>();
  for (const entry of entries) {
    const sqlFile = `${entry.tag}.sql`;
    const sqlPath = path.join(migrationsFolder, sqlFile);
    if (!fs.existsSync(sqlPath)) {
      throw new Error(`Missing migration SQL file "${sqlFile}" listed in _journal.json`);
    }
    expectedSqlFiles.add(sqlFile);

    const snapshotFile = `${String(entry.idx).padStart(4, '0')}_snapshot.json`;
    const snapshotPath = path.join(migrationsFolder, 'meta', snapshotFile);
    if (!fs.existsSync(snapshotPath)) {
      throw new Error(`Missing Drizzle snapshot "${snapshotFile}" for migration "${entry.tag}"`);
    }
  }

  const actualSqlFiles = fs.readdirSync(migrationsFolder).filter((name) => name.endsWith('.sql'));
  for (const sqlFile of actualSqlFiles) {
    if (!expectedSqlFiles.has(sqlFile)) {
      throw new Error(`Migration SQL file "${sqlFile}" is not listed in meta/_journal.json`);
    }
  }

  return { checkedEntries: entries.length };
}

function main() {
  const { checkedEntries } = verifyMigrationsFolder(MIGRATIONS_FOLDER);
  console.log(`✓ Verified ${checkedEntries} migration(s) in ${MIGRATIONS_FOLDER}`);
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  try {
    main();
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
