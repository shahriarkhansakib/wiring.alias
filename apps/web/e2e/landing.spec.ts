import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations, horizontalOverflow, pageHeading, prepareDemo } from './support';

// The landing page (`/`, skeleton B1): the hero's one primary action, How it works and pricing
// (D11). It reads no demo data, so these tests need no checkpoint; `prepareDemo` (delays off,
// signed out) is called only where a test clicks through to a page that does.

const LANDING_TITLE = 'More customers from your Facebook and Instagram ads';
const main = (page: Page) => page.getByRole('main');

test.describe('happy paths', () => {
  test('Start a free chat opens the intake chat', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/');
    await expect(pageHeading(page, LANDING_TITLE)).toBeVisible();
    await main(page).getByRole('link', { name: 'Start a free chat' }).click();
    await expect(page).toHaveURL('/chat');
    await expect(pageHeading(page, 'Chat with Alias')).toBeVisible();
  });

  test('the hero’s Sign in link opens /sign-in', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/');
    await main(page).getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL('/sign-in');
  });
});

test.describe('edge cases', () => {
  // Amendment A2: assert the structure, not words. A testimonials section would be an extra
  // section or heading here.
  test('the page has exactly the hero, How it works and pricing, in that order', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(main(page).getByRole('region')).toHaveCount(3);
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText([LANDING_TITLE]);
    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText([
      'How it works',
      'Pricing',
    ]);
    await expect(
      main(page).getByRole('region', { name: 'How it works' }).getByRole('listitem'),
    ).toHaveCount(6);
  });

  test('pricing: three tiers, each marked Placeholder, under the early-access banner, with nothing to buy', async ({
    page,
  }) => {
    await page.goto('/');
    const pricing = main(page).getByRole('region', { name: 'Pricing' });
    await expect(pricing.getByText('Free during early access')).toBeVisible();
    await expect(pricing.getByRole('heading', { level: 3 })).toHaveText([
      'Starter',
      'Growth',
      'Scale',
    ]);
    await expect(pricing.getByText('Placeholder', { exact: true })).toHaveCount(3);
    await expect(pricing.getByText('৳30,000.00')).toBeVisible();
    // D11: the only call to action on the page is Start a free chat (and the Sign in link).
    await expect(main(page).getByRole('button')).toHaveCount(0);
    await expect(main(page).getByRole('link')).toHaveText(['Start a free chat', 'Sign in']);
  });

  test('at 375px nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(pageHeading(page, LANDING_TITLE)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/');
      await expect(pageHeading(page, LANDING_TITLE)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('without JavaScript the page still renders and Start a free chat is a real link', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    await expect(pageHeading(page, LANDING_TITLE)).toBeVisible();
    await expect(main(page).getByRole('link', { name: 'Start a free chat' })).toHaveAttribute(
      'href',
      '/chat',
    );
    await context.close();
  });
});
