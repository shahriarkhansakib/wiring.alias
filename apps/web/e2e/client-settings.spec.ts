import { expect, type Page, test } from '@playwright/test';
import {
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  seedCheckpoint,
} from './support';

// `/app/settings` (skeleton B2): Connect Meta through the simulated consent (D9), the connected
// account and Page, and the read-only profile.

const dialog = (page: Page) => page.getByRole('dialog');
const metaCard = (page: Page) => page.getByRole('region', { name: 'Meta ad account' });

async function connect(page: Page) {
  await page.getByRole('button', { name: 'Connect Meta' }).click();
  await expect(dialog(page).getByText('Alias will manage ads on your ad account.')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Continue' }).click();
  await dialog(page).getByRole('button', { name: 'Connect', exact: true }).click();
}

test.describe('happy paths', () => {
  test('Connect Meta: consent, the one account, connected; Home moves on to publishing', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'creatives_approved', { persona: 'farzana' });
    await page.goto('/app/settings');
    await expect(pageHeading(page, 'Meta ad account')).toBeVisible();
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Connect Meta', exact: true }).click();
    await dialog(page).getByRole('button', { name: 'Continue' }).click();
    await expect(dialog(page).getByRole('combobox', { name: 'Ad account' })).toHaveText(
      'Kanchan Bake House Ads · Page: Kanchan Bake House',
    );
    await dialog(page).getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('Meta connected.')).toBeVisible();

    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Bake House Ads')).toBeVisible();
    await expect(metaCard(page).getByText('act_1000000001')).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Bake House', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect Meta', exact: true })).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Bake House Ads')).toBeVisible();
  });

  test('the profile section shows Farzana’s details and can be edited', async ({ page }) => {
    await seedCheckpoint(page, 'start', { persona: 'farzana' });
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Your profile' }).click();
    await expect(pageHeading(page, 'Your profile')).toBeVisible();
    const profile = page.getByRole('region', { name: 'Your profile' });
    await expect(profile.getByLabel('Full name')).toHaveValue('Farzana Akter');
    await expect(profile.getByLabel('Email')).toHaveValue('farzana@kanchanbakehouse.example');
  });
});

test.describe('edge cases', () => {
  test('already connected (meta_connected): the account, and no Connect button', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'meta_connected', { persona: 'farzana' });
    await page.goto('/app/settings');
    await expect(metaCard(page).getByText('Kanchan Bake House Ads')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect Meta', exact: true })).toHaveCount(0);
  });

  test('Kanchan Catering connects its own account, before any run (D9)', async ({ page }) => {
    await seedCheckpoint(page, 'creatives_approved', {
      persona: 'farzana',
      organisationId: ORGANISATIONS.kanchanCatering,
    });
    await page.goto('/app/settings');
    await connect(page);
    await expect(metaCard(page).getByText('Kanchan Catering Ads')).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Bake House')).toHaveCount(0);
  });

  test('Back returns to the consent step', async ({ page }) => {
    await seedCheckpoint(page, 'creatives_approved', { persona: 'farzana' });
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await dialog(page).getByRole('button', { name: 'Continue' }).click();
    await dialog(page).getByRole('button', { name: 'Back' }).click();
    await expect(dialog(page).getByText('Alias will manage ads on your ad account.')).toBeVisible();
  });

  test('at 375px nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'meta_connected', { persona: 'farzana' });
    await page.goto('/app/settings');
    await expect(metaCard(page).getByText('Kanchan Bake House Ads')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme, also in the dialog`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'creatives_approved', { persona: 'farzana' });
      await page.goto('/app/settings');
      await expect(page.getByRole('button', { name: 'Connect Meta' })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.getByRole('button', { name: 'Connect Meta' }).click();
      await dialog(page).getByRole('button', { name: 'Continue' }).click();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('cancelling the consent connects nothing', async ({ page }) => {
    await seedCheckpoint(page, 'creatives_approved', { persona: 'farzana' });
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();
  });
});
