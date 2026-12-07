import type { DemoState } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import {
  adminNav,
  clientNav,
  DEMO_STORAGE_KEY,
  horizontalOverflow,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  seedDemo,
  storyCampaignId,
  waitForDemoReady,
} from './support';

/** `results_in` without the story campaign's results: a live campaign still running. */
function liveCampaignState(): { state: DemoState; campaignId: string } {
  const results = buildCheckpoint('results_in');
  const campaignId = storyCampaignId(results);
  const state: DemoState = {
    ...results,
    campaignMetrics: results.campaignMetrics.filter((m) => m.campaignId !== campaignId),
    insights: results.insights.filter((insight) => insight.campaignId !== campaignId),
  };
  return { state, campaignId };
}

// The demo toolbar (D10): on every page, muted, labelled "Demo", collapsible, pushing the page
// down. View as (signing in through it; the journey does too), Reset demo, Skip to results, the
// Design system link.

const toolbar = (page: Page) => page.getByRole('region', { name: 'Demo' });
const viewAs = (page: Page) => page.getByRole('combobox', { name: 'View as' });

async function chooseViewAs(page: Page, name: string) {
  await viewAs(page).click();
  await page.getByRole('option', { name }).click();
}

async function resetDemoTo(page: Page, checkpoint: string) {
  await page.getByRole('combobox', { name: 'Checkpoint' }).click();
  await page.getByRole('option', { name: checkpoint }).click();
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await expect(page.getByRole('dialog', { name: 'Reset the demo?' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByText(`Demo reset to “${checkpoint}”`)).toBeVisible();
}

/** How many campaigns the saved demo has: 1 (Shapla Weaves') before `results_in`, 2 from it. */
async function savedCampaignCount(page: Page): Promise<number> {
  return page.evaluate((key) => {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    return (saved.campaigns ?? []).length;
  }, DEMO_STORAGE_KEY);
}

test.describe('happy paths', () => {
  test('View as signs in as each persona and goes to their home, then signs out to /', async ({
    page,
  }) => {
    await prepareDemo(page);
    await page.goto('/');
    await waitForDemoReady(page);

    await chooseViewAs(page, 'Farzana Akter');
    await expect(page).toHaveURL('/app');
    await expect(clientNav(page)).toBeVisible();

    // From inside the client area: the page being left must not send Tanvir to /sign-in.
    await chooseViewAs(page, 'Tanvir Hasan');
    await expect(page).toHaveURL('/admin');
    await expect(adminNav(page)).toBeVisible();
    await expect(adminNav(page).getByRole('link', { name: 'Staff' })).toHaveCount(0);

    await chooseViewAs(page, 'Nusrat Jahan');
    await expect(page).toHaveURL('/admin');
    await expect(adminNav(page).getByRole('link', { name: 'Staff' })).toBeVisible();

    await chooseViewAs(page, 'Signed out');
    await expect(page).toHaveURL('/');
    await expect(
      pageHeading(page, 'More customers from your Facebook and Instagram ads'),
    ).toBeVisible();
  });

  test('Reset demo to a checkpoint survives a reload, and the Select starts at Start again', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');
    await waitForDemoReady(page);

    await resetDemoTo(page, 'Results in');
    expect(await savedCampaignCount(page)).toBe(2);
    // The viewer stays signed in as Farzana.
    await expect(viewAs(page)).toHaveText('Farzana Akter');

    await page.reload();
    await waitForDemoReady(page);
    expect(await savedCampaignCount(page)).toBe(2);
    await expect(page.getByRole('combobox', { name: 'Checkpoint' })).toHaveText('Start');

    await resetDemoTo(page, 'Start');
    expect(await savedCampaignCount(page)).toBe(1);
  });

  test('the toolbar collapses, says so to screen readers, and stays collapsed after a reload', async ({
    page,
  }) => {
    await prepareDemo(page);
    await page.goto('/');
    await waitForDemoReady(page);
    const hide = toolbar(page).getByRole('button', { name: 'Hide demo tools' });
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    await hide.click();

    const show = toolbar(page).getByRole('button', { name: 'Show demo tools' });
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await expect(viewAs(page)).toBeHidden();

    await page.reload();
    await expect(show).toBeVisible();
    await expect(viewAs(page)).toBeHidden();
    await show.click();
    await expect(viewAs(page)).toBeVisible();
  });

  test('Design system in the toolbar opens /design and is marked current there', async ({
    page,
  }) => {
    await prepareDemo(page);
    await page.goto('/');
    const link = toolbar(page).getByRole('link', { name: 'Design system' });
    await link.click();
    await expect(page).toHaveURL('/design');
    await expect(link).toHaveAttribute('aria-current', 'page');
  });

  test('Skip to results: a live campaign reports its results, and the button turns off', async ({
    page,
  }) => {
    const { state, campaignId } = liveCampaignState();
    await seedDemo(page, state, 'farzana');
    await page.goto(`/app/campaigns/${campaignId}`);
    await expect(page.getByText('No results yet')).toBeVisible();
    const skip = toolbar(page).getByRole('button', { name: 'Skip to results' });
    await expect(skip).toHaveAccessibleDescription(
      'Jumps 14 days: live campaigns report their results.',
    );
    await skip.click();
    await expect(page.getByText('14 days later: the results are in.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'What Alias learned' })).toBeVisible();
    await expect(skip).toBeDisabled();
  });
});

test.describe('edge cases', () => {
  test('Skip to results is off when no live campaign is waiting (results in)', async ({ page }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto('/admin');
    await waitForDemoReady(page);
    await expect(toolbar(page).getByRole('button', { name: 'Skip to results' })).toBeDisabled();
  });

  test('the toolbar is on every kind of page: public, client, admin and 404', async ({ page }) => {
    await prepareDemo(page, 'nusrat');
    for (const path of ['/', '/sign-in', '/admin', '/no-such-page']) {
      await page.goto(path);
      await expect(toolbar(page), path).toBeVisible();
    }
  });

  test('at 375px the toolbar pushes the page down instead of covering it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await prepareDemo(page, 'farzana');
    for (const path of ['/', '/app/brief']) {
      await page.goto(path);
      await waitForDemoReady(page);
      const bar = await toolbar(page).boundingBox();
      const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
      expect(bar && heading && heading.y >= bar.y + bar.height, path).toBe(true);
      expect(await toolbar(page).evaluate((element) => getComputedStyle(element).position)).toBe(
        'static',
      );
      expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    }
  });

  test('Tab reaches the toolbar controls before the page', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/');
    await waitForDemoReady(page);
    await page.keyboard.press('Tab');
    await expect(viewAs(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('combobox', { name: 'Checkpoint' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Reset demo' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(toolbar(page).getByRole('link', { name: 'Design system' })).toBeFocused();
  });
});

test.describe('error cases', () => {
  test('Cancel in the confirm dialog changes nothing', async ({ page }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');
    await waitForDemoReady(page);
    await page.getByRole('combobox', { name: 'Checkpoint' }).click();
    await page.getByRole('option', { name: 'Results in' }).click();
    await page.getByRole('button', { name: 'Reset demo' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    // Still before Results in: Kanchan Bake House has no campaign.
    await expect(page.getByText('Demo reset to')).toHaveCount(0);
    expect(await savedCampaignCount(page)).toBeLessThan(2);
  });

  test('a blocked localStorage still lets the toolbar collapse (just not remembered)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('blocked');
        },
      });
    });
    await prepareDemo(page);
    await page.goto('/');
    await waitForDemoReady(page);
    await toolbar(page).getByRole('button', { name: 'Hide demo tools' }).click();
    await expect(viewAs(page)).toBeHidden();
  });
});
