/**
 * The one shared delay helper for simulated work: the AI "typing" a reply, "generating…" a plan
 * or creatives, "publishing" to Meta. The app waits a realistic time so the loading states show.
 *
 * **The switch:** set `globalThis.__ALIAS_DEMO_NO_DELAYS__ = true` and every delay is zero.
 * - Vitest sets it in `test/setup.ts`.
 * - Playwright sets it before the page loads:
 *   `await page.addInitScript(() => { globalThis.__ALIAS_DEMO_NO_DELAYS__ = true; });`
 * It is a plain global, so no special build is needed and production is unaffected unless
 * something sets it.
 */
export type WorkKind = 'reply' | 'generate' | 'publish';

/** How long each kind of simulated work takes in the app, in milliseconds. */
export const SIMULATED_DELAY_MS: Record<WorkKind, number> = {
  reply: 1200,
  generate: 2500,
  publish: 2000,
};

type DelaySwitch = { __ALIAS_DEMO_NO_DELAYS__?: boolean };

/** Are simulated delays turned off (tests)? */
export function delaysAreOff(): boolean {
  return (globalThis as DelaySwitch).__ALIAS_DEMO_NO_DELAYS__ === true;
}

/** Waits as long as `kind` of work takes, or not at all when delays are off. */
export async function simulateWork(kind: WorkKind): Promise<void> {
  if (delaysAreOff()) return;
  await new Promise((resolve) => setTimeout(resolve, SIMULATED_DELAY_MS[kind]));
}
