import { expect, type Page, test } from '@playwright/test';
import { pageHeading, prepareDemo } from './support';

// The slim site header of the public pages and /design: the wordmark home and a Sign in link.
// (The Design system link and the theme toggle moved to the demo toolbar: demo-toolbar.spec.ts.)

const header = (page: Page) => page.getByRole('banner');
const wordmark = (page: Page) => header(page).getByRole('link', { name: 'Alias' });
const signInLink = (page: Page) => header(page).getByRole('link', { name: 'Sign in' });

test.describe('happy paths', () => {
  test('Sign in on / opens /sign-in, and the wordmark there returns to /', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/');
    await signInLink(page).click();
    await expect(page).toHaveURL('/sign-in');
    await expect(pageHeading(page, 'Sign in')).toBeVisible();

    await wordmark(page).click();
    await expect(page).toHaveURL('/');
    await expect(
      pageHeading(page, 'More customers from your Facebook and Instagram ads'),
    ).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('/design keeps the slim header', async ({ page }) => {
    await page.goto('/design');
    await expect(wordmark(page)).toHaveAttribute('href', '/');
    await expect(signInLink(page)).toHaveAttribute('href', '/sign-in');
  });

  test('at 375px both links show and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(wordmark(page)).toBeVisible();
    await expect(signInLink(page)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('error cases', () => {
  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('both links are real <a href> elements that still navigate', async ({ page }) => {
      await page.goto('/');
      await signInLink(page).click();
      await expect(page).toHaveURL('/sign-in');
      await wordmark(page).click();
      await expect(page).toHaveURL('/');
    });
  });
});
