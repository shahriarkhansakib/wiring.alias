import type { CheckpointId, DemoState } from '@alias/contracts';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';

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
  padmaPottery: 'org-padma-pottery',
  sreemangalLeaf: 'org-sreemangal-leaf',
  karnafuliLeather: 'org-karnafuli-leather',
  bananiBotanicals: 'org-banani-botanicals',
  uttaraFitwear: 'org-uttara-fitwear',
  gazipurNursery: 'org-gazipur-nursery',
} as const;

export type PersonaKey = keyof typeof PERSONAS;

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

/**
 * Turns the simulated delays off and, when `persona` is given, signs this tab in via the real
 * Better Auth API and seeds the demo `sessionStorage` for still-mocked screens.
 */
export async function prepareDemo(
  page: Page,
  persona?: PersonaKey,
  organisationId: string = ORGANISATIONS.kanchanBakeHouse,
) {
  const session = persona
    ? {
        personaId: PERSONAS[persona],
        selectedOrganisationId: persona === 'farzana' ? organisationId : null,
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
  if (persona) {
    await signInViaApi(page, persona);
  } else {
    await signOutViaApi(page);
  }
}

/** Marks a tab whose demo was seeded, so a reload keeps what the test did since. */
const SEEDED_FLAG_KEY = 'alias-demo:e2e-seeded';

/**
 * Starts the tab from a demo state without clicking through Reset demo (amendment A1 on #11):
 * writes `state` to `localStorage` before the first page loads, as the store saves it (signed
 * out; the session is per tab), then calls `prepareDemo` for the delays and the persona. The
 * state is written once per tab, so a reload in the test keeps the changes made since. For the
 * same reason a second call on the same page has no effect: seed once, before the first `goto`.
 * `demo-toolbar.spec.ts` keeps the one test that resets through the UI.
 */
export async function seedDemo(
  page: Page,
  state: DemoState,
  persona?: PersonaKey,
  organisationId?: string,
) {
  const saved = { ...state, session: { personaId: null, selectedOrganisationId: null } };
  await page.addInitScript(
    ({ key, flagKey, value }) => {
      if (window.sessionStorage.getItem(flagKey) !== null) return;
      window.localStorage.setItem(key, value);
      window.sessionStorage.setItem(flagKey, 'yes');
    },
    { key: DEMO_STORAGE_KEY, flagKey: SEEDED_FLAG_KEY, value: JSON.stringify(saved) },
  );
  await prepareDemo(page, persona, organisationId);
}

/**
 * Starts the tab at a checkpoint, built in Node with the data layer's own replay
 * (`buildCheckpoint`), so it is exactly what Reset demo would load.
 */
export async function seedCheckpoint(
  page: Page,
  checkpoint: CheckpointId,
  { persona, organisationId }: { persona?: PersonaKey; organisationId?: string } = {},
): Promise<DemoState> {
  const state = buildCheckpoint(checkpoint);
  await seedDemo(page, state, persona, organisationId);
  return state;
}

/** The id of the story organisation's campaign in a seeded state (generated by the replay). */
export function storyCampaignId(state: DemoState): string {
  const campaign = state.campaigns.find(
    (candidate) => candidate.organisationId === ORGANISATIONS.kanchanBakeHouse,
  );
  if (!campaign) throw new Error('This state has no campaign for Kanchan Bake House.');
  return campaign.id;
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

/** Waits until the toolbar's Checkpoint select is interactive: the page has hydrated. */
export async function waitForDemoReady(page: Page) {
  await expect(page.getByRole('combobox', { name: 'Checkpoint' })).toBeEnabled();
}
