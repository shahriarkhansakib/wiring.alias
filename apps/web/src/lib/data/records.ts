import type { DemoState, IsoDateTime } from '@alias/contracts';
import { addMinutes } from '@/mocks/demo-clock';
import { DemoError } from './errors';

/**
 * Small helpers the transitions share: ids, the demo clock, finding and replacing records.
 */

/**
 * The next id for a new record: `<prefix>-<n>`, where `n` starts at the collection's size + 1 and
 * skips any id already taken. Fixture ids have a different, readable shape
 * (`brief-shapla-1-v1`), so the two can't collide; the skip is a second guard.
 * Deterministic: the same state always gives the same id.
 */
export function nextId(prefix: string, records: readonly { id: string }[]): string {
  const taken = new Set(records.map((record) => record.id));
  let n = records.length + 1;
  while (taken.has(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

/**
 * Moves the demo clock on by one minute and returns the new time. Every transition that writes
 * records stamps them with this time, so no two steps share a time and nothing reads the real
 * clock.
 */
export function tick(state: DemoState): { state: DemoState; now: IsoDateTime } {
  const now = addMinutes(state.clock, 1);
  return { state: { ...state, clock: now }, now };
}

/** The record with this id, or a `not_found` error naming what was looked for. */
export function findById<T extends { id: string }>(
  records: readonly T[],
  id: string,
  what: string,
): T {
  const record = records.find((candidate) => candidate.id === id);
  if (!record) throw new DemoError('not_found', `No ${what} with id "${id}".`);
  return record;
}

/** A copy of the list with the record of the same id replaced. */
export function replaceById<T extends { id: string }>(records: readonly T[], updated: T): T[] {
  return records.map((record) => (record.id === updated.id ? updated : record));
}

/** The highest version of a versioned output (brief, plan, creative set), or `null`. */
export function latestVersion<T extends { version: number }>(versions: readonly T[]): T | null {
  return versions.reduce<T | null>(
    (latest, candidate) =>
      latest === null || candidate.version > latest.version ? candidate : latest,
    null,
  );
}

/** A deep copy, so a screen can never change the store by changing what a read returned. */
export function copy<T>(value: T): T {
  return structuredClone(value);
}
