import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// /design/demo-data checks the data layer's hook in a real browser against the production build:
// the server sends only loading states, demo data appears after hydration, one change updates
// every reader, two tabs keep their own persona, and a broken or blocked localStorage falls back
// to the start fixtures.
const PATH = '/design/demo-data';
const STORAGE_KEY = 'alias-demo:v1';
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Opens the page with simulated delays off (the switch in src/lib/data/simulate-work.ts). */
async function openDemoData(page: Page) {
  await page.addInitScript(() => {
    (globalThis as { __ALIAS_DEMO_NO_DELAYS__?: boolean }).__ALIAS_DEMO_NO_DELAYS__ = true;
  });
  await page.goto(PATH);
  await expect(page.getByRole('button', { name: 'Sign in as Farzana Akter' })).toBeVisible();
}

/** Collects console errors and warnings (a hydration mismatch is reported as an error). */
function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

test.describe('happy paths', () => {
  // With JavaScript off, the page shows exactly what the server rendered. (The raw HTML can't be
  // searched for UI text: next-intl ships every message string to the browser in it.)
  test('the server renders loading states and no demo data', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(PATH);
    await expect(page.getByRole('status')).toHaveCount(2);
    await expect(page.getByText('Loading the demo personas…')).toBeAttached();
    await expect(page.getByText('Farzana Akter')).toHaveCount(0);
    await expect(page.getByTestId('signed-in-as')).toHaveCount(0);
    await context.close();
  });

  test('after hydration the personas appear, with no console errors or warnings', async ({
    page,
  }) => {
    const problems = collectProblems(page);
    await openDemoData(page);
    await expect(page.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByTestId('signed-in-as')).toHaveText('Nobody is signed in');
    expect(problems).toEqual([]);
  });

  test('signing in from the list updates the other card, and survives a reload', async ({
    page,
  }) => {
    await openDemoData(page);
    await page.getByRole('button', { name: 'Sign in as Tanvir Hasan' }).click();
    await expect(page.getByTestId('signed-in-as')).toHaveText('Signed in as Tanvir Hasan');
    await page.reload();
    await expect(page.getByTestId('signed-in-as')).toHaveText('Signed in as Tanvir Hasan');
  });
});

test.describe('edge cases', () => {
  // The session is per tab (sessionStorage); the demo itself is shared (localStorage).
  test('two tabs keep their own signed-in persona', async ({ context }) => {
    const clientTab = await context.newPage();
    const staffTab = await context.newPage();
    await openDemoData(clientTab);
    await openDemoData(staffTab);

    await clientTab.getByRole('button', { name: 'Sign in as Farzana Akter' }).click();
    await staffTab.getByRole('button', { name: 'Sign in as Tanvir Hasan' }).click();
    await expect(staffTab.getByTestId('signed-in-as')).toHaveText('Signed in as Tanvir Hasan');

    await clientTab.reload();
    await expect(clientTab.getByTestId('signed-in-as')).toHaveText('Signed in as Farzana Akter');
  });

  test('no horizontal scroll at 375px wide', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openDemoData(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openDemoData(page);
      const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      const summary = results.violations.map(
        ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
      );
      expect(summary).toEqual([]);
    });
  }

  test('is kept out of search engines', async ({ page }) => {
    await openDemoData(page);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });
});

test.describe('error cases', () => {
  test('a corrupted saved demo falls back to the start fixtures', async ({ page }) => {
    const problems = collectProblems(page);
    await page.addInitScript((key) => {
      localStorage.setItem(key, '{"schemaVersion": 1, "this is": "not a demo"');
    }, STORAGE_KEY);
    await openDemoData(page);
    await expect(page.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByTestId('signed-in-as')).toHaveText('Nobody is signed in');
    expect(problems).toEqual([]);
  });

  test('a localStorage that throws still shows the demo, in memory', async ({ page }) => {
    await page.addInitScript(() => {
      const blocked = () => {
        throw new DOMException('Storage is blocked', 'SecurityError');
      };
      Object.defineProperty(window, 'localStorage', { get: blocked, configurable: true });
    });
    await openDemoData(page);
    await page.getByRole('button', { name: 'Sign in as Nusrat Jahan' }).click();
    await expect(page.getByTestId('signed-in-as')).toHaveText('Signed in as Nusrat Jahan');
  });
});
