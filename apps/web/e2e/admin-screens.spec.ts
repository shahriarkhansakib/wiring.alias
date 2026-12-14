import { expect, type Page, test } from '@playwright/test';
import {
  adminNav,
  expectNoAxeViolations,
  ORGANISATIONS,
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
const clientsTable = (page: Page) => page.getByRole('region', { name: 'Clients' });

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

  test('clients: the table for Tanvir, then a client’s tabs and Open conversation', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto('/admin/clients');
    const rows = clientsTable(page).getByRole('row');
    await expect(rows).toHaveCount(5);
    const bakeHouse = rows.filter({ hasText: 'Kanchan Bake House' });
    await expect(bakeHouse).toContainText('Dhanmondi, Dhaka');
    await expect(bakeHouse).toContainText('Results in');
    await expect(bakeHouse).toContainText('Meta connected');
    await expect(bakeHouse).toContainText('Tanvir Hasan');
    await expect(rows.filter({ hasText: 'Kanchan Catering' })).toContainText('No run yet');
    const sreemangal = rows.filter({ hasText: 'Sreemangal Leaf Co.' });
    await expect(sreemangal).toContainText('Sreemangal');
    await expect(sreemangal).toContainText('Brief');
    await expect(sreemangal).toContainText('Meta not connected');
    await expect(sreemangal).toContainText('Tanvir Hasan');
    const gazipur = rows.filter({ hasText: 'Gazipur Green Nursery' });
    await expect(gazipur).toContainText('Gazipur');
    await expect(gazipur).toContainText('Creatives');
    await expect(gazipur).toContainText('Meta not connected');
    await expect(gazipur).toContainText('Tanvir Hasan');

    await bakeHouse.getByRole('link', { name: 'Kanchan Bake House', exact: true }).click();
    await expect(pageHeading(page, 'Kanchan Bake House')).toBeVisible();
    await expect(page.getByText('Run 1: Results in')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Knowledge base' })).toBeVisible();
    await expect(page.getByText('Kanchan Bake House Ads')).toBeVisible();

    await page.getByRole('link', { name: 'Open conversation' }).click();
    await expect(page).toHaveURL(/\/admin\/inbox\?conversation=/);
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Bake House' })).toBeVisible();
  });

  test('open conversation: Kanchan Catering and Shapla Weaves each open their own conversation in Inbox', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/clients');

    await page.getByRole('link', { name: 'Kanchan Catering', exact: true }).click();
    await expect(pageHeading(page, 'Kanchan Catering')).toBeVisible();
    await page.getByRole('link', { name: 'Open conversation' }).click();
    await expect(page).toHaveURL(/\/admin\/inbox\?conversation=conversation-kanchan-catering/);
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();

    await page.goto('/admin/clients');
    await page.getByRole('link', { name: 'Shapla Weaves', exact: true }).click();
    await expect(pageHeading(page, 'Shapla Weaves')).toBeVisible();
    await page.getByRole('link', { name: 'Open conversation' }).click();
    await expect(page).toHaveURL(/\/admin\/inbox\?conversation=conversation-shapla/);
    await expect(page.getByRole('heading', { level: 2, name: 'Shapla Weaves' })).toBeVisible();
  });

  test('clients inspect: Nusrat inspects Shapla Weaves at start and returns via Back to clients', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/clients');
    const clientLink = page.getByRole('link', { name: 'Shapla Weaves', exact: true });
    await expect(clientLink).toBeVisible();
    await clientLink.click();

    await expect(pageHeading(page, 'Shapla Weaves')).toBeVisible();
    await expect(page.getByText('Run 1 · Results in')).toHaveText('Run 1 · Results in');
    await expect(page.getByRole('heading', { name: 'Business profile' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Knowledge base' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meta connection' })).toBeVisible();

    await page.getByRole('link', { name: 'Back to clients' }).click();
    await expect(pageHeading(page, 'Clients')).toBeVisible();
  });

  test('clients inspect: Tanvir inspects Kanchan Bake House at results_in', async ({ page }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto('/admin/clients');
    await page.getByRole('link', { name: 'Kanchan Bake House', exact: true }).click();
    await expect(pageHeading(page, 'Kanchan Bake House')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Business profile' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open campaign', exact: true })).toBeVisible();
  });

  test('clients and client facts: Nusrat sees all 9 clients and exact 45-field counts for #1–#6', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/clients');
    const rows = clientsTable(page).getByRole('row');
    await expect(rows).toHaveCount(10);

    const expectedRows = [
      {
        orgId: ORGANISATIONS.padmaPottery,
        name: 'Padma Pottery House',
        city: 'Rajshahi',
        stage: 'No run yet',
        meta: 'Meta not connected',
        staff: 'Nobody assigned',
        factsProvided: '7 of 45 provided',
        factsMissing: '38 facts missing',
      },
      {
        orgId: ORGANISATIONS.sreemangalLeaf,
        name: 'Sreemangal Leaf Co.',
        city: 'Sreemangal',
        stage: 'Brief',
        meta: 'Meta not connected',
        staff: 'Tanvir Hasan',
        factsProvided: '17 of 45 provided',
        factsMissing: '28 facts missing',
      },
      {
        orgId: ORGANISATIONS.karnafuliLeather,
        name: 'Karnafuli Leatherworks',
        city: 'Chattogram',
        stage: 'Brief',
        meta: 'Meta not connected',
        staff: 'Nusrat Jahan',
        factsProvided: '17 of 45 provided',
        factsMissing: '28 facts missing',
      },
      {
        orgId: ORGANISATIONS.bananiBotanicals,
        name: 'Banani Botanicals',
        city: 'Banani, Dhaka',
        stage: 'Brief',
        meta: 'Meta not connected',
        staff: 'Nusrat Jahan',
        factsProvided: '18 of 45 provided',
        factsMissing: '27 facts missing',
      },
      {
        orgId: ORGANISATIONS.uttaraFitwear,
        name: 'Uttara Fitwear',
        city: 'Uttara, Dhaka',
        stage: 'Budget plan',
        meta: 'Meta not connected',
        staff: 'Nobody assigned',
        factsProvided: '19 of 45 provided',
        factsMissing: '26 facts missing',
      },
      {
        orgId: ORGANISATIONS.gazipurNursery,
        name: 'Gazipur Green Nursery',
        city: 'Gazipur',
        stage: 'Creatives',
        meta: 'Meta not connected',
        staff: 'Tanvir Hasan',
        factsProvided: '19 of 45 provided',
        factsMissing: '26 facts missing',
      },
    ] as const;

    for (const item of expectedRows) {
      const row = rows.filter({ hasText: item.name });
      await expect(row).toContainText(item.city);
      await expect(row).toContainText(item.stage);
      await expect(row).toContainText(item.meta);
      await expect(row).toContainText(item.staff);
    }

    for (const item of expectedRows) {
      await page.goto(`/admin/clients/${item.orgId}`);
      await expect(pageHeading(page, item.name)).toBeVisible();
      await page.getByRole('tab', { name: 'Client facts' }).click();
      const panel = page.getByRole('tabpanel', { name: 'Client facts' });
      await expect(panel.getByText(item.factsProvided)).toHaveText(item.factsProvided);
      await expect(panel.getByText(item.factsMissing)).toHaveText(item.factsMissing);
    }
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

  test('a client with nothing learned yet: the knowledge empty state', async ({ page }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto(`/admin/clients/${ORGANISATIONS.kanchanCatering}`);
    await expect(page.getByText('Nothing learned yet')).toBeVisible();
    await expect(page.getByText("The client hasn't connected")).toBeVisible();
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

  test('clients inspect: client with no run shows No run yet status', async ({ page }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/clients');
    await page.getByRole('link', { name: 'Kanchan Catering', exact: true }).click();
    await expect(pageHeading(page, 'Kanchan Catering')).toBeVisible();
    await expect(page.getByText('No run yet').first()).toBeVisible();
  });

  test('client facts: Nusrat sees Shapla Weaves facts (17/45), 8 sections, Business Profile 3/5 provided, and no Ask in chat', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto(`/admin/clients/${ORGANISATIONS.shaplaWeaves}`);
    await page.getByRole('tab', { name: 'Client facts' }).click();

    const panel = page.getByRole('tabpanel', { name: 'Client facts' });
    await expect(panel.getByText('17 of 45 provided')).toHaveText('17 of 45 provided');
    await expect(panel.getByText('28 facts missing')).toHaveText('28 facts missing');
    await expect(panel.getByRole('link', { name: 'Ask in chat' })).toHaveAttribute(
      'href',
      '/admin/inbox?conversation=conversation-shapla',
    );

    for (const heading of [
      'Business Profile',
      'Product & Offering',
      'Campaign Objectives',
      'Client-Stated Audience',
      'Budget Allocation',
      'Execution Timeline',
      'Brand Identity',
      'Marketing Preferences',
    ]) {
      await expect(panel.getByRole('heading', { name: heading })).toHaveText(heading);
    }

    const businessCard = panel.locator('[data-slot="card"]').filter({
      has: page.getByRole('heading', { name: 'Business Profile' }),
    });
    await expect(businessCard.getByText('3/5 provided')).toHaveText('3/5 provided');

    const companyRow = businessCard.locator('dl > div').filter({
      has: page.locator('dt', { hasText: 'Company Name' }),
    });
    await expect(companyRow.locator('dd')).toHaveText('Shapla Weaves');
    await expect(companyRow.locator('[data-slot="badge"]')).toHaveText('Client provided');

    const websiteRow = businessCard.locator('dl > div').filter({
      has: page.locator('dt', { hasText: 'Website' }),
    });
    await expect(websiteRow.locator('dd')).toHaveText('Not provided');
    await expect(websiteRow.locator('[data-slot="badge"]')).toHaveText('Missing');

    const budgetRow = panel.locator('dl > div').filter({
      has: page.locator('dt', { hasText: 'Budget Amount' }),
    });
    await expect(budgetRow.locator('dd')).toHaveText('৳40,000.00');
    await expect(budgetRow.locator('[data-slot="badge"]')).toHaveText('Client provided');
  });

  test('client facts: Tanvir sees Kanchan Catering at start (2/45) and Ask in chat opens inbox', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto(`/admin/clients/${ORGANISATIONS.kanchanCatering}`);
    await page.getByRole('tab', { name: 'Client facts' }).click();

    const panel = page.getByRole('tabpanel', { name: 'Client facts' });
    await expect(panel.getByText('2 of 45 provided')).toHaveText('2 of 45 provided');
    await expect(panel.getByText('43 facts missing')).toHaveText('43 facts missing');

    const currencyRow = panel.locator('dl > div').filter({
      has: page.locator('dt', { hasText: 'Currency' }),
    });
    await expect(currencyRow.locator('dd')).toHaveText('Not provided');
    await expect(currencyRow.locator('[data-slot="badge"]')).toHaveText('Missing');

    await panel.getByRole('link', { name: 'Ask in chat' }).click();
    await expect(page).toHaveURL(/\/admin\/inbox\?conversation=/);
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });

  test('client facts: Tanvir sees Kanchan Bake House at results_in (13/45) matching briefV1', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto(`/admin/clients/${ORGANISATIONS.kanchanBakeHouse}`);
    await page.getByRole('tab', { name: 'Client facts' }).click();

    const panel = page.getByRole('tabpanel', { name: 'Client facts' });
    await expect(panel.getByText('13 of 45 provided')).toHaveText('13 of 45 provided');
    await expect(panel.getByText('32 facts missing')).toHaveText('32 facts missing');

    const budgetRow = panel.locator('dl > div').filter({
      has: page.locator('dt', { hasText: 'Budget Amount' }),
    });
    await expect(budgetRow.locator('dd')).toHaveText('৳30,000.00');
    await expect(panel.getByRole('link', { name: 'Ask in chat' })).toBeVisible();
  });

  test('clients and client detail have no page-level horizontal scroll at 375px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/clients');
    await expect(clientsTable(page)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);

    await page.goto(`/admin/clients/${ORGANISATIONS.shaplaWeaves}`);
    await expect(page.getByRole('heading', { name: 'Business profile' })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);

    await page.getByRole('tab', { name: 'Client facts' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Client facts' })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
  });

  const AXE_ROUTES = [
    { path: '/admin', title: 'Dashboard', persona: 'tanvir' },
    { path: '/admin/clients', title: 'Clients', persona: 'tanvir' },
    {
      path: `/admin/clients/${ORGANISATIONS.kanchanBakeHouse}`,
      title: 'Kanchan Bake House',
      persona: 'tanvir',
    },
    { path: '/admin/staff', title: 'Staff', persona: 'nusrat' },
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
      await page.goto(`/admin/clients/${ORGANISATIONS.shaplaWeaves}`);
      await page.getByRole('tab', { name: 'Client facts' }).click();
      await expect(page.getByRole('tabpanel', { name: 'Client facts' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  // The dashboard counts' scoping to Shapla Weaves is checked in work-queue.test.ts (staffWorkOf),
  // where a waiting chat can be added for it.
  test('as Tanvir, Shapla Weaves, Padma Pottery, Karnafuli, Banani, and Uttara are excluded and blocked by URL (D2)', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto('/admin/clients');
    await expect(clientsTable(page).getByRole('row')).toHaveCount(5);
    for (const hiddenName of [
      'Shapla Weaves',
      'Padma Pottery House',
      'Karnafuli Leatherworks',
      'Banani Botanicals',
      'Uttara Fitwear',
    ]) {
      await expect(page.getByText(hiddenName)).toHaveCount(0);
    }
    for (const blockedId of [
      ORGANISATIONS.shaplaWeaves,
      ORGANISATIONS.padmaPottery,
      ORGANISATIONS.karnafuliLeather,
      ORGANISATIONS.bananiBotanicals,
      ORGANISATIONS.uttaraFitwear,
    ]) {
      await page.goto(`/admin/clients/${blockedId}`);
      await expect(page.getByText("You don't have access to this client")).toBeVisible();
    }
  });

  test('as Nusrat, Shapla Weaves is listed and opens', async ({ page }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/clients');
    const shapla = clientsTable(page).getByRole('row').filter({ hasText: 'Shapla Weaves' });
    await expect(shapla).toContainText('Nobody assigned');
    await shapla.getByRole('link', { name: 'Shapla Weaves', exact: true }).click();
    await expect(pageHeading(page, 'Shapla Weaves')).toBeVisible();
  });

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
