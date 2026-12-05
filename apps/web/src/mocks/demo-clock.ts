import type { IsoDateTime } from '@alias/contracts';

/**
 * The demo's fixed starting time: 1 November 2026, 10:00 in Dhaka. Every fixture time is this plus
 * or minus an offset, and every action moves the demo clock on from here. Nothing in the demo
 * reads the real time, so a replay always gives the same state.
 */
export const BASE_TIME: IsoDateTime = '2026-11-01T10:00:00+06:00';

/** Dhaka is UTC+6 all year (no daylight saving). */
const DHAKA_OFFSET_MINUTES = 6 * 60;
const MS_PER_MINUTE = 60_000;

/**
 * `time` plus `minutes` (negative goes back), printed in Dhaka time with a `+06:00` offset, so
 * every time in the demo has the same shape: `2026-11-01T10:05:00+06:00`.
 */
export function addMinutes(time: IsoDateTime, minutes: number): IsoDateTime {
  const instant = Date.parse(time) + minutes * MS_PER_MINUTE;
  const dhakaWallClock = new Date(instant + DHAKA_OFFSET_MINUTES * MS_PER_MINUTE);
  // toISOString prints UTC: shifted by six hours it shows Dhaka's wall-clock time.
  return `${dhakaWallClock.toISOString().slice(0, 19)}+06:00`;
}

/** Shorthands for fixture times, relative to `BASE_TIME`. */
export const minutesFromBase = (minutes: number): IsoDateTime => addMinutes(BASE_TIME, minutes);
export const daysFromBase = (days: number): IsoDateTime => addMinutes(BASE_TIME, days * 24 * 60);
