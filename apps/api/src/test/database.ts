import { eq } from 'drizzle-orm';
import { createDatabase } from '../db/client.js';
import { user } from '../db/schema.js';
import type { AppEnvConfig } from '../shared/env.js';

/**
 * A raw Drizzle handle for integration tests that arrange data or check rows directly. The
 * container no longer exposes `db`, so tests open their own pool; close it in `afterAll`.
 */
export function openTestDatabase(env: Pick<AppEnvConfig, 'databaseUrl'>) {
  const database = createDatabase(env.databaseUrl);
  return { db: database.db, close: database.close };
}

export type TestDatabase = ReturnType<typeof openTestDatabase>;

/**
 * Marks a user as enrolled in 2FA. The platform policy is on by default in tests, so a staff user
 * without it is refused on every staff route.
 */
export async function enrolInTwoFactor(database: TestDatabase, userId: string): Promise<void> {
  await database.db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, userId));
}
