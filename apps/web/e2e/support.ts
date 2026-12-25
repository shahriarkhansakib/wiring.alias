import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Shared helpers for the Playwright specs. Everyone signs in through the real Better Auth API with
 * the accounts that `global-setup.ts` seeds; a spec that needs an organisation or a campaign creates
 * its own through the API.
 */

/** axe rule tags for WCAG 2.0, 2.1 and 2.2, levels A and AA. */
export const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The seeded accounts: a client, a staff member and a super admin. */
export type PersonaKey = 'farzana' | 'tanvir' | 'nusrat';

export const E2E_PASSWORD = 'E2eTestPassword123!';

export const E2E_ACCOUNTS: Record<PersonaKey, { email: string; name: string }> = {
  farzana: { email: 'farzana@e2e.alias.local', name: 'Farzana Akter' },
  tanvir: { email: 'tanvir@e2e.alias.local', name: 'Tanvir Hasan' },
  nusrat: { email: 'nusrat@e2e.alias.local', name: 'Nusrat Jahan' },
};

/** Signs the browser context in via the real Better Auth endpoint. */
export async function signInViaApi(page: Page, persona: PersonaKey): Promise<void> {
  await page.context().clearCookies();
  const response = await page.request.post('/api/auth/sign-in/email', {
    headers: { origin: 'http://localhost:3100' },
    data: {
      email: E2E_ACCOUNTS[persona].email,
      password: E2E_PASSWORD,
    },
  });
  if (!response.ok()) {
    throw new Error(`E2E sign-in failed for ${persona}: ${response.status()}`);
  }
}

/** Signs the browser context out via the real Better Auth endpoint. */
export async function signOutViaApi(page: Page): Promise<void> {
  await page.context().clearCookies();
}

/** Starts the test signed in as `persona`, or signed out without one. */
export async function startAs(page: Page, persona?: PersonaKey): Promise<void> {
  if (persona) await signInViaApi(page, persona);
  else await signOutViaApi(page);
}

/** Fails the test on any axe WCAG 2.2 AA violation on the page as it is now. */
export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
  expect(results.violations).toEqual([]);
}

/** The page's `<h1>`. */
export const pageHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

/** The shells' navigation landmarks (from `md` up, so at the default desktop width). */
export const clientNav = (page: Page) => page.getByRole('navigation', { name: 'Client area' });
export const campaignNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Campaign sections' });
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
