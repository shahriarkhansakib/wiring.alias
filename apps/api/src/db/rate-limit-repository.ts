import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { generateId } from '../shared/id.js';
import type { RateLimiterPort, RateLimitOptions, RateLimitResult } from '../shared/rate-limit.js';
import { rateLimit } from './schema.js';

export function createDrizzleRateLimiter(
  db: NodePgDatabase<Record<string, unknown>>,
): RateLimiterPort {
  return {
    async consume(key: string, options: RateLimitOptions): Promise<RateLimitResult> {
      const now = Date.now();
      const rows = await db
        .insert(rateLimit)
        .values({
          id: generateId(),
          key,
          count: 1,
          lastRequest: now,
        })
        .onConflictDoUpdate({
          target: rateLimit.key,
          set: {
            count: sql`CASE WHEN ${now} - ${rateLimit.lastRequest} >= ${options.windowMs} THEN 1 ELSE ${rateLimit.count} + 1 END`,
            lastRequest: sql`CASE WHEN ${now} - ${rateLimit.lastRequest} >= ${options.windowMs} THEN ${now} ELSE ${rateLimit.lastRequest} END`,
          },
        })
        .returning({
          count: rateLimit.count,
          lastRequest: rateLimit.lastRequest,
        });

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to record rate limit state');
      }

      const allowed = row.count <= options.maxRequests;
      const retryAfterSeconds = allowed
        ? 0
        : Math.max(1, Math.ceil((row.lastRequest + options.windowMs - now) / 1000));

      return {
        allowed,
        count: row.count,
        retryAfterSeconds,
      };
    },
  };
}
