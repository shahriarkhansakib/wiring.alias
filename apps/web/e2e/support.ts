import { expect, type Page } from '@playwright/test';

/**
 * Shared helpers for the skeleton's Playwright specs.
 *
 * The demo session lives in the tab's `sessionStorage` (`src/lib/data/AGENTS.md`), so most tests
 * sign in by writing it before the page loads, which is fast and needs no clicks. One test in
 * `demo-toolbar.spec.ts` signs in through **View as** and one in `sign-in.spec.ts` through
 * `/sign-in`, so the real ways in are covered too.
 */

/** axe rule tags for WCAG 2.0, 2.1 and 2.2, levels A and AA. */
export const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The data layer's storage keys (`src/lib/data/store.ts`). */
export const DEMO_STORAGE_KEY = 'alias-demo:v1';
export const SESSION_STORAGE_KEY = 'alias-demo:v1:session';

/** Fixture ids (`src/mocks`). */
export const PERSONAS = {
  farzana: 'persona-farzana',
  tanvir: 'persona-tanvir',
  nusrat: 'persona-nusrat',
} as const;
export const ORGANISATIONS = {
  kanchanBakeHouse: 'org-kanchan-bake-house',
  kanchanCatering: 'org-kanchan-catering',
  shaplaWeaves: 'org-shapla-weaves',
} as const;

export type PersonaKey = keyof typeof PERSONAS;

/**
 * Turns the simulated delays off and, when `persona` is given, signs this tab in before any page
 * script runs. The session is written only if the tab has none yet, so a sign-out or "View as"
 * during the test survives a reload.
 */
export async function prepareDemo(page: Page, persona?: PersonaKey) {
  const session = persona
    ? {
        personaId: PERSONAS[persona],
        selectedOrganisationId: persona === 'farzana' ? ORGANISATIONS.kanchanBakeHouse : null,
      }
    : null;
  await page.addInitScript(
    ({ key, value }) => {
      (globalThis as { __ALIAS_DEMO_NO_DELAYS__?: boolean }).__ALIAS_DEMO_NO_DELAYS__ = true;
      if (value && window.sessionStorage.getItem(key) === null) {
        window.sessionStorage.setItem(key, JSON.stringify(value));
      }
    },
    { key: SESSION_STORAGE_KEY, value: session },
  );
}

/** The page's `<h1>`. */
export const pageHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

/** The shells' navigation landmarks (from `md` / `lg` up, so at the default desktop width). */
export const clientNav = (page: Page) => page.getByRole('navigation', { name: 'Client area' });
export const adminNav = (page: Page) => page.getByRole('navigation', { name: 'Admin panel' });

/** How far the page scrolls sideways (0 or less means no horizontal scroll). */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** Collects console errors and warnings (React reports a hydration mismatch as an error). */
export function collectConsoleProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/** Waits until the toolbar's View as shows a persona or "Signed out": the page has hydrated. */
export async function waitForDemoReady(page: Page) {
  await expect(page.getByRole('combobox', { name: 'View as' })).toBeEnabled();
}
