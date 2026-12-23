import { expect, type Page, test } from '@playwright/test';
import {
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  seedCheckpoint,
} from './support';

// Budget plan and Creatives review inside `/app/campaigns?org=...&step=plan|creatives`.

const PLAN_URL = `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=plan`;
const CREATIVES_URL = `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=creatives`;

const WAITING = 'The Alias team is preparing this';
const dialog = (page: Page) => page.getByRole('dialog');

test.describe('happy paths', () => {
  test('the plan: total, split, expected range and research; Approve → Home asks for the creatives', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'plan_in_client_review', { persona: 'farzana' });
    await page.goto(PLAN_URL);
    await expect(pageHeading(page, 'Kanchan Bake House')).toBeVisible();
    await expect(page.getByText('৳30,000.00')).toBeVisible();
    await expect(page.getByText('14 days', { exact: true })).toBeVisible();
    await expect(page.getByText('150–250 message conversations')).toBeVisible();
    const split = page.getByRole('region', { name: 'Budget split by placement' });
    await expect(split.getByRole('row', { name: /Facebook Feed.*৳15,000\.00/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What we found' })).toBeVisible();

    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await dialog(page).getByRole('button', { name: 'Approve plan' }).click();
    await expect(page.getByText('Plan approved. Alias is making your creatives.')).toBeVisible();
    await expect(page).toHaveURL('/app');
    await expect(pageHeading(page, 'Home')).toBeVisible();
    await page.goto(PLAN_URL);
    await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  });

  test('the creatives: four previews; Approve all → Home asks to connect Meta (D9)', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'farzana' });
    await page.goto(CREATIVES_URL);
    await expect(pageHeading(page, 'Kanchan Bake House')).toBeVisible();
    const grid = page.getByRole('list', { name: 'Your creatives' });
    await expect(grid.getByRole('listitem')).toHaveCount(4);
    await expect(grid.getByRole('group', { name: /^Feed ad:/ })).toHaveCount(2);
    await expect(grid.getByRole('group', { name: /^Story ad:/ })).toHaveCount(2);
    await expect(grid.getByRole('img').first()).toHaveAttribute('alt', /.+/);

    await page.getByRole('button', { name: 'Approve all' }).click();
    await dialog(page).getByRole('button', { name: 'Approve all' }).click();
    await expect(page).toHaveURL('/app');
    await expect(pageHeading(page, 'Home')).toBeVisible();
    await page.goto(CREATIVES_URL);
    await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('before staff approve the plan: the waiting state on /app/plan', async ({ page }) => {
    await seedCheckpoint(page, 'brief_approved', { persona: 'farzana' });
    await page.goto(PLAN_URL);
    await expect(page.getByText(WAITING)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  });

  test('before staff approve the creatives: the waiting state on /app/creatives', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'farzana' });
    await page.goto(CREATIVES_URL);
    await expect(page.getByText(WAITING)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve all' })).toHaveCount(0);
  });

  for (const path of [PLAN_URL, CREATIVES_URL]) {
    test(`${path} at 375px: nothing scrolls sideways`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'farzana' });
      await page.goto(path);
      await expect(
        page
          .getByText('Approved', { exact: true })
          .or(page.getByText('Client review', { exact: true })),
      ).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on both screens in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'farzana' });
      await page.goto(PLAN_URL);
      await expect(page.getByRole('link', { name: 'See your next step' })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.goto(CREATIVES_URL);
      await expect(page.getByRole('button', { name: 'Approve all' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('an approved plan can’t be approved again: read-only, with the next step', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'farzana' });
    await page.goto(PLAN_URL);
    await expect(page.getByText('Approved', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'See your next step' })).toHaveAttribute(
      'href',
      '/app',
    );
  });

  test('approved creatives can’t be approved again', async ({ page }) => {
    await seedCheckpoint(page, 'creatives_approved', { persona: 'farzana' });
    await page.goto(CREATIVES_URL);
    await expect(page.getByText('Approved', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve all' })).toHaveCount(0);
  });
});
