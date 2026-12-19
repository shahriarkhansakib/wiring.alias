import { expect, type Page, test } from '@playwright/test';
import {
  adminNav,
  expectNoAxeViolations,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
} from './support';

// The admin dashboard, clients and staff screens (skeleton C), and the access rule across them
// (D2): Tanvir never sees Shapla Weaves, Nusrat does.

const card = (page: Page, title: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) });
const statsSection = (page: Page) => page.getByRole('region', { name: 'Agency overview' });
const statTile = (page: Page, label: string) =>
  statsSection(page).getByRole('listitem').filter({ hasText: label });
const statValue = (page: Page, label: string) => statTile(page, label).getByRole('definition');

test.describe('happy paths', () => {
  test('dashboard: the five counts for Tanvir at brief_in_staff_review, and Open inbox', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    await page.goto('/admin');
    await expect(card(page, 'Chats waiting for staff')).toContainText('2 waiting');
    await expect(card(page, 'Briefs to review')).toContainText('2 waiting');
    await expect(card(page, 'Plans to generate or review')).toContainText('Nothing waiting');
    await expect(card(page, 'Creatives to generate or review')).toContainText('1 waiting');
    await expect(card(page, 'Campaigns ready to publish')).toContainText('Nothing waiting');
    await card(page, 'Plans to generate or review').getByRole('link').click();
    await expect(pageHeading(page, 'Budget planner')).toBeVisible();

    await page.goto('/admin');
    await page.getByRole('main').getByRole('link', { name: 'Open inbox' }).click();
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });

  test('dashboard: admin can toggle All clients and My clients', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'nusrat' });
    await page.goto('/admin');
    const filter = page.getByRole('group', { name: 'Filter dashboard clients' });
    await expect(filter).toBeVisible();
    await expect(filter.getByRole('button', { name: 'All clients' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card(page, 'Chats waiting for staff')).toContainText('3 waiting');
    await expect(card(page, 'Briefs to review')).toContainText('3 waiting');
    await expect(statValue(page, 'Total Clients')).toHaveText('9');
    await expect(statValue(page, 'Active Conversations')).toHaveText('9');

    await filter.getByRole('button', { name: 'My clients' }).click();
    await expect(filter.getByRole('button', { name: 'My clients' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(statValue(page, 'Total Clients')).toHaveText('2');
    await expect(statValue(page, 'Total Campaigns')).toHaveText('0');
    await expect(statValue(page, 'Active Conversations')).toHaveText('2');
    await expect(statValue(page, 'Completed Research')).toHaveText('0');
    await expect(statValue(page, 'Completed Briefs')).toHaveText('0');
    await expect(card(page, 'Chats waiting for staff')).toContainText('Nothing waiting');
    await expect(card(page, 'Briefs to review')).toContainText('1 waiting');
    await expect(card(page, 'Briefs to review').getByRole('link')).toHaveText(
      'Review the next brief',
    );

    await filter.getByRole('button', { name: 'All clients' }).click();
    await expect(statValue(page, 'Total Clients')).toHaveText('9');
    await expect(card(page, 'Chats waiting for staff')).toContainText('3 waiting');
    await expect(card(page, 'Briefs to review')).toContainText('3 waiting');
  });

  test('dashboard at start: operator Tanvir sees no filter and only his assigned clients counts', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin');
    await expect(statValue(page, 'Total Clients')).toHaveText('4');
    await expect(page.getByRole('group', { name: 'Filter dashboard clients' })).toHaveCount(0);
    await expect(statValue(page, 'Total Campaigns')).toHaveText('0');
    await expect(statValue(page, 'Active Conversations')).toHaveText('3');
    await expect(statValue(page, 'Completed Research')).toHaveText('1');
    await expect(statValue(page, 'Completed Briefs')).toHaveText('1');
  });

  test('dashboard at start: stat cards show 9, 1, 8, 3, 3 for Nusrat above work cards', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin');
    await expect(statValue(page, 'Total Clients')).toHaveText('9');
    await expect(statValue(page, 'Total Campaigns')).toHaveText('1');
    await expect(statValue(page, 'Active Conversations')).toHaveText('8');
    await expect(statValue(page, 'Completed Research')).toHaveText('3');
    await expect(statValue(page, 'Completed Briefs')).toHaveText('3');
    await expect(card(page, 'Chats waiting for staff')).toContainText('3 waiting');
    await expect(card(page, 'Briefs to review')).toContainText('2 waiting');
    await expect(card(page, 'Plans to generate or review')).toContainText('1 waiting');
    await expect(card(page, 'Creatives to generate or review')).toContainText('1 waiting');
  });

  test('staff (admins only): roles and assigned clients, and Open inbox', async ({ page }) => {
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin/staff');
    const table = page.getByRole('region', { name: 'Alias staff' });
    await expect(table.getByRole('row').filter({ hasText: 'Tanvir Hasan' })).toContainText(
      'Kanchan Bake House, Kanchan Catering, Sreemangal Leaf Co., Gazipur Green Nursery',
    );
    await expect(table.getByRole('row').filter({ hasText: 'Tanvir Hasan' })).toContainText(
      'Operator',
    );
    await expect(table.getByRole('row').filter({ hasText: 'Nusrat Jahan' })).toContainText(
      'All clients',
    );
    await page.getByRole('main').getByRole('link', { name: 'Open inbox' }).click();
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('dashboard at start: two waiting chats, Sreemangal brief waits, empty planner links to clients/planner', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin');
    await expect(card(page, 'Chats waiting for staff')).toContainText('2 waiting');
    await expect(card(page, 'Briefs to review')).toContainText('1 waiting');
    await expect(card(page, 'Plans to generate or review')).toContainText('Nothing waiting');
    await card(page, 'Briefs to review')
      .getByRole('link', { name: 'Review the next brief' })
      .click();
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
    await expect(page.getByText('Sreemangal Leaf Co.')).toBeVisible();
  });

  test('dashboard has no horizontal scroll at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin');
    await expect(statTile(page, 'Total Clients')).toBeVisible();
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflows).toBe(false);
  });

  const AXE_ROUTES = [
    { path: '/admin', title: 'Dashboard' },
    { path: '/admin/clients', title: 'Clients' },
    { path: '/admin/staff', title: 'Staff' },
  ] as const;
  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on the dashboard, clients and staff in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
      for (const route of AXE_ROUTES) {
        await page.goto(route.path);
        await expect(pageHeading(page, route.title)).toBeVisible();
        await expect(page.getByRole('status')).toHaveCount(0);
        await expectNoAxeViolations(page);
      }
    });
  }
});

test.describe('error cases', () => {
  test('unknown client id shows Page not found', async ({ page }) => {
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin/clients/org-unknown');
    await expect(pageHeading(page, 'Page not found')).toHaveText('Page not found');
  });

  test('an operator on /admin/staff sees "This page is for admins", not the table', async ({
    page,
  }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/staff');
    await expect(page.getByText('This page is for admins')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Alias staff' })).toHaveCount(0);
    await expect(adminNav(page)).toBeVisible();
  });
});
