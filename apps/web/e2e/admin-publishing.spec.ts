import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, pageHeading, signInViaApi } from './support';

// Publishing queue (`/admin/publishing`, Issue #186): read-only paginated cross-client overview
// backed by `GET /api/v1/publishing-queue`.

const NOW = '2026-12-24T04:00:00.000Z';

test.describe('happy paths', () => {
  test('shows ready-to-publish and live campaigns and opens the campaign Live step', async ({
    page,
  }) => {
    await signInViaApi(page, 'tanvir');
    await page.route('**/api/v1/publishing-queue?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              organisation: {
                id: '11111111-1111-4111-8111-111111111111',
                name: 'Kanchan Bake House',
              },
              campaign: {
                id: '21111111-1111-4111-8111-111111111111',
                number: 1,
                name: 'Eid Launch',
                stage: 'publishing',
                startedAt: NOW,
              },
              meta: {
                status: 'connected',
                adAccountName: 'Kanchan Ads',
                adAccountId: 'act_1',
                pageName: 'Kanchan Page',
              },
              creativeSet: {
                id: '31111111-1111-4111-8111-111111111111',
                version: 1,
                status: 'approved',
              },
              approvedPlan: {
                id: '41111111-1111-4111-8111-111111111111',
                version: 1,
                totalPoisha: 3000000,
              },
              publishedCampaign: null,
              queueStatus: 'ready_to_publish',
              missing: [],
            },
            {
              organisation: {
                id: '12222222-2222-4222-8222-222222222222',
                name: 'Shapla Weaves',
              },
              campaign: {
                id: '22222222-2222-4222-8222-222222222222',
                number: 1,
                name: 'Eid Launch',
                stage: 'live',
                startedAt: NOW,
              },
              meta: {
                status: 'connected',
                adAccountName: 'Shapla Ads',
                adAccountId: 'act_2',
                pageName: 'Shapla Page',
              },
              creativeSet: {
                id: '32222222-2222-4222-8222-222222222222',
                version: 1,
                status: 'approved',
              },
              approvedPlan: {
                id: '42222222-2222-4222-8222-222222222222',
                version: 1,
                totalPoisha: 4000000,
              },
              publishedCampaign: {
                id: '52222222-2222-4222-8222-222222222222',
                organisationId: '12222222-2222-4222-8222-222222222222',
                campaignId: '22222222-2222-4222-8222-222222222222',
                creativeSetId: '32222222-2222-4222-8222-222222222222',
                name: 'Eid Launch',
                status: 'live',
                budgetPoisha: 4000000,
                publishedByUserId: '62222222-2222-4222-8222-222222222222',
                publishedAt: NOW,
              },
              queueStatus: 'live',
              missing: [],
            },
          ],
          pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
        }),
      });
    });

    await page.goto('/admin/publishing');
    await expect(pageHeading(page, 'Publishing queue')).toBeVisible();

    const readyRow = page.getByRole('link', { name: /Kanchan Bake House.*Eid Launch/ });
    const liveRow = page.getByRole('link', { name: /Shapla Weaves.*Eid Launch/ });
    await expect(readyRow).toContainText('Ready to publish');
    await expect(liveRow).toContainText('Live');

    await readyRow.click();
    await expect(page).toHaveURL(
      /\/admin\/campaign\?organisation=11111111-1111-4111-8111-111111111111&campaign=21111111-1111-4111-8111-111111111111&step=live/,
    );
  });
});

test.describe('edge cases', () => {
  test('empty queue shows Nothing to publish', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    await page.route('**/api/v1/publishing-queue?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
      });
    });

    await page.goto('/admin/publishing');
    await expect(page.getByText('Nothing to publish')).toBeVisible();
  });

  test('missing Meta prerequisite is shown clearly and pagination works', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    await page.route('**/api/v1/publishing-queue?*', async (route) => {
      const url = new URL(route.request().url());
      const reqPage = Number(url.searchParams.get('page') ?? '1');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              organisation: {
                id: '11111111-1111-4111-8111-111111111111',
                name: reqPage === 1 ? 'Waiting Bakery' : 'Page Two Bakery',
              },
              campaign: {
                id:
                  reqPage === 1
                    ? '21111111-1111-4111-8111-111111111111'
                    : '22222222-2222-4222-8222-222222222222',
                number: 1,
                name: 'Launch',
                stage: 'publishing',
                startedAt: NOW,
              },
              meta: {
                status: 'not_connected',
                adAccountName: null,
                adAccountId: null,
                pageName: null,
              },
              creativeSet: null,
              approvedPlan: null,
              publishedCampaign: null,
              queueStatus: 'waiting_for_meta',
              missing: ['meta_not_connected'],
            },
          ],
          pagination: { page: reqPage, limit: 20, total: 21, totalPages: 2 },
        }),
      });
    });

    await page.goto('/admin/publishing');
    await expect(page.getByText('Missing: Meta not connected')).toBeVisible();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('link', { name: /Page Two Bakery/ })).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await signInViaApi(page, 'tanvir');
      await page.goto('/admin/publishing');
      await expect(pageHeading(page, 'Publishing queue')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('a client gets 403 from GET /api/v1/publishing-queue', async ({ page }) => {
    await signInViaApi(page, 'farzana');
    const res = await page.request.get('/api/v1/publishing-queue?page=1&limit=20');
    expect(res.status()).toBe(403);
  });

  test('API failure shows error state with working retry', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    let fail = true;
    await page.route('**/api/v1/publishing-queue?*', async (route) => {
      if (fail) {
        fail = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin/publishing');
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  });
});
