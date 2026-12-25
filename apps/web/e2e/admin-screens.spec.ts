import { expect, type Page, test } from '@playwright/test';
import {
  adminNav,
  E2E_PASSWORD,
  expectNoAxeViolations,
  pageHeading,
  prepareDemo,
  signInViaApi,
} from './support';

// Admin Dashboard (`/admin`), Clients (`/admin/clients`), and Staff (`/admin/staff`) on the real
// backend APIs (Issue #186).

const emptyPaginated = JSON.stringify({
  items: [],
  pagination: { page: 1, limit: 5, total: 0, totalPages: 0 },
});

async function mockAllDashboardQueuesEmpty(page: Page) {
  for (const pattern of [
    '**/api/v1/conversations?*',
    '**/api/v1/brief-queue?*',
    '**/api/v1/planner-queue?*',
    '**/api/v1/creative-queue?*',
    '**/api/v1/publishing-queue?*',
  ]) {
    await page.route(pattern, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: emptyPaginated,
      });
    });
  }
}

test.describe('happy paths', () => {
  test('dashboard on an empty database shows zero counts, empty states, and Open inbox', async ({
    page,
  }) => {
    await signInViaApi(page, 'tanvir');
    await mockAllDashboardQueuesEmpty(page);

    await page.goto('/admin');
    await expect(pageHeading(page, 'Dashboard')).toBeVisible();
    for (const sectionTitle of [
      'Chats waiting for staff',
      'Briefs to generate or review',
      'Plans to generate or review',
      'Creatives to generate or review',
      'Campaigns ready to publish',
    ]) {
      const section = page.getByRole('region', { name: sectionTitle });
      await expect(section).toBeVisible();
      await expect(section).toContainText('Nothing waiting');
    }

    await page.getByRole('main').getByRole('link', { name: 'Open inbox' }).click();
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });

  test('dashboard shows the total of each staff filter on the real API', async ({
    page,
    browser,
  }) => {
    // A new campaign without a brief, so at least one card has work.
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const headers = { origin: 'http://localhost:3100' };
    const clientContext = await browser.newContext();
    try {
      const signUp = await clientContext.request.post('/api/auth/sign-up/email', {
        headers,
        data: {
          name: `Owner ${suffix}`,
          email: `dashboard-owner-${suffix}@e2e.alias.local`,
          password: E2E_PASSWORD,
        },
      });
      expect(signUp.ok()).toBe(true);
      const orgRes = await clientContext.request.post('/api/v1/organisations', {
        headers,
        data: { name: `Dashboard Client ${suffix}` },
      });
      expect(orgRes.status()).toBe(201);
      const { organisation } = (await orgRes.json()) as { organisation: { id: string } };
      const campaignRes = await clientContext.request.post(
        `/api/v1/organisations/${organisation.id}/campaigns`,
        { headers, data: { name: 'Winter launch' } },
      );
      expect(campaignRes.status()).toBe(201);
    } finally {
      await clientContext.close();
    }

    await signInViaApi(page, 'tanvir');
    const cards = [
      {
        title: 'Chats waiting for staff',
        path: '/api/v1/conversations',
        filter: 'waitingForStaff',
      },
      { title: 'Briefs to generate or review', path: '/api/v1/brief-queue', filter: null },
      {
        title: 'Plans to generate or review',
        path: '/api/v1/planner-queue',
        filter: 'waitingForStaff',
      },
      {
        title: 'Creatives to generate or review',
        path: '/api/v1/creative-queue',
        filter: 'waitingForStaff',
      },
      {
        title: 'Campaigns ready to publish',
        path: '/api/v1/publishing-queue',
        filter: 'readyToPublish',
      },
    ];
    const responses = Promise.all(
      cards.map(({ path, filter }) =>
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return url.pathname === path && (!filter || url.searchParams.get(filter) === 'true');
        }),
      ),
    );
    await page.goto('/admin');
    const totals = await Promise.all(
      (await responses).map(async (response) => {
        const body = (await response.json()) as { pagination: { total: number } };
        return body.pagination.total;
      }),
    );

    expect(totals[1]).toBeGreaterThan(0);
    for (const [index, { title }] of cards.entries()) {
      const total = totals[index] ?? 0;
      await expect(page.getByRole('region', { name: title })).toContainText(
        total > 0 ? `${total} waiting` : 'Nothing waiting',
      );
    }
  });

  test('staff (admins only): lists real platform admins from GET /api/v1/platform/admins and Open inbox', async ({
    page,
  }) => {
    await signInViaApi(page, 'nusrat');
    await page.goto('/admin/staff');
    const table = page.getByRole('region', { name: 'Alias staff' });
    await expect(table).toBeVisible();
    await expect(table.getByRole('row').filter({ hasText: 'Nusrat Jahan' })).toContainText(
      'Super admin',
    );
    await expect(table.getByRole('row').filter({ hasText: 'Tanvir Hasan' })).toContainText(
      'Platform admin',
    );

    await page.getByRole('main').getByRole('link', { name: 'Open inbox' }).click();
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('dashboard distinguishes two clients with the same campaign name', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    await mockAllDashboardQueuesEmpty(page);
    const now = new Date().toISOString();

    await page.route('**/api/v1/brief-queue?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              organisation: { id: '11111111-1111-4111-8111-111111111111', name: 'Alpha Bakery' },
              campaign: {
                id: '21111111-1111-4111-8111-111111111111',
                number: 1,
                name: 'Eid Launch',
                stage: 'brief',
                startedAt: now,
              },
              brief: {
                id: '31111111-1111-4111-8111-111111111111',
                version: 1,
                status: 'staff_review',
                budget: 3000000,
                durationDays: 14,
                updatedAt: now,
              },
            },
            {
              organisation: { id: '12222222-2222-4222-8222-222222222222', name: 'Beta Crafts' },
              campaign: {
                id: '22222222-2222-4222-8222-222222222222',
                number: 1,
                name: 'Eid Launch',
                stage: 'brief',
                startedAt: now,
              },
              brief: {
                id: '32222222-2222-4222-8222-222222222222',
                version: 1,
                status: 'staff_review',
                budget: 2500000,
                durationDays: 14,
                updatedAt: now,
              },
            },
          ],
          pagination: { page: 1, limit: 5, total: 2, totalPages: 1 },
        }),
      });
    });

    await page.goto('/admin');
    const briefsSection = page.getByRole('region', { name: 'Briefs to generate or review' });
    await expect(
      briefsSection.getByRole('link', { name: /Alpha Bakery.*Eid Launch/ }),
    ).toBeVisible();
    await expect(
      briefsSection.getByRole('link', { name: /Beta Crafts.*Eid Launch/ }),
    ).toBeVisible();
  });

  test('a campaign without a brief says so and opens its Brief step, and the number is the full total', async ({
    page,
  }) => {
    await signInViaApi(page, 'tanvir');
    await mockAllDashboardQueuesEmpty(page);
    const organisationId = '11111111-1111-4111-8111-111111111111';
    const campaignId = '21111111-1111-4111-8111-111111111111';
    await page.route('**/api/v1/brief-queue?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              organisation: { id: organisationId, name: 'Alpha Bakery' },
              campaign: {
                id: campaignId,
                number: 1,
                name: 'Eid Launch',
                stage: 'brief',
                startedAt: new Date().toISOString(),
              },
              brief: null,
            },
          ],
          pagination: { page: 1, limit: 5, total: 12, totalPages: 3 },
        }),
      });
    });

    await page.goto('/admin');
    const briefsSection = page.getByRole('region', { name: 'Briefs to generate or review' });
    await expect(briefsSection).toContainText('12 waiting');
    const row = briefsSection.getByRole('link', { name: /Alpha Bakery.*Eid Launch/ });
    await expect(row).toContainText('Needs a brief');
    await expect(row).toHaveAttribute(
      'href',
      `/admin/campaign?organisation=${organisationId}&campaign=${campaignId}&step=brief`,
    );
  });

  test('dashboard has no horizontal scroll at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signInViaApi(page, 'nusrat');
    await page.goto('/admin');
    await expect(pageHeading(page, 'Dashboard')).toBeVisible();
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
      await signInViaApi(page, 'nusrat');
      for (const route of AXE_ROUTES) {
        await page.goto(route.path);
        await expect(pageHeading(page, route.title)).toBeVisible();
        await expectNoAxeViolations(page);
      }
    });
  }
});

test.describe('error cases', () => {
  test('one failing dashboard section shows an error with retry and does not blank the whole dashboard', async ({
    page,
  }) => {
    await signInViaApi(page, 'tanvir');
    await mockAllDashboardQueuesEmpty(page);

    let failCreatives = true;
    await page.route('**/api/v1/creative-queue?*', async (route) => {
      if (failCreatives) {
        failCreatives = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: emptyPaginated,
      });
    });

    await page.goto('/admin');
    const creativesSection = page.getByRole('region', { name: 'Creatives to generate or review' });
    await expect(creativesSection.getByRole('alert')).toBeVisible();

    // Other sections still render normally.
    await expect(page.getByRole('region', { name: 'Briefs to generate or review' })).toContainText(
      'Nothing waiting',
    );
    await expect(page.getByRole('region', { name: 'Plans to generate or review' })).toContainText(
      'Nothing waiting',
    );

    // Retrying the failed section recovers it cleanly.
    await creativesSection.getByRole('button', { name: 'Try again' }).click();
    await expect(creativesSection).toContainText('Nothing waiting');
  });

  test('clients get 403 from every staff queue endpoint', async ({ page }) => {
    await signInViaApi(page, 'farzana');
    for (const endpoint of [
      '/api/v1/brief-queue?page=1&limit=20',
      '/api/v1/planner-queue?page=1&limit=20',
      '/api/v1/creative-queue?page=1&limit=20',
      '/api/v1/publishing-queue?page=1&limit=20',
      '/api/v1/conversations?page=1&limit=20',
      '/api/v1/platform/admins',
    ]) {
      const res = await page.request.get(endpoint);
      expect(res.status(), `${endpoint} should return 403 for clients`).toBe(403);
    }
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
