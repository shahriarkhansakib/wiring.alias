import type { DemoState } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import {
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  seedCheckpoint,
  seedDemo,
  storyCampaignId,
} from './support';

// `/app/campaigns`, `/app/campaigns/[id]` and `/app/history` (skeleton B2), from `results_in`:
// the story's numbers exactly, the insight summary only (D14), knowledge and past runs.

const CAMPAIGN = 'Kanchan Bake House: custom cakes and Eid cookie boxes';
const tile = (page: Page, label: string) =>
  page.getByRole('term').filter({ hasText: label }).locator('xpath=following-sibling::dd[1]');

test.describe('happy paths', () => {
  test('the campaign shows the story’s numbers exactly and the summary', async ({ page }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto(`/app/campaigns/${storyCampaignId(state)}`);
    await expect(pageHeading(page, CAMPAIGN)).toBeVisible();
    await expect(page.locator('[data-slot="badge"]', { hasText: 'Live' })).toBeVisible();

    await expect(tile(page, 'Spend')).toHaveText('৳28,450.00');
    await expect(tile(page, 'Impressions')).toHaveText('182,400');
    await expect(tile(page, 'Clicks')).toHaveText('3,720');
    await expect(tile(page, 'Click-through rate (CTR)')).toHaveText('2.04%');
    await expect(tile(page, 'Cost per click (CPC)')).toHaveText('৳7.65');
    await expect(tile(page, 'Messages')).toHaveText('214');

    const insight = page.getByRole('region', { name: 'What Alias learned' });
    await expect(insight).toContainText('Your ads started 214 message conversations');

    await page.getByRole('link', { name: 'Chat with Alias about these results' }).click();
    await expect(page).toHaveURL('/app/chat');
  });

  test('the campaigns list opens the campaign and switches 6-stage workspace tabs', async ({
    page,
  }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto('/app/campaigns');
    await expect(page.getByRole('link', { name: 'Kanchan Catering', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Kanchan Bake House', exact: true }).click();
    await expect(page).toHaveURL(`/app/campaigns/${storyCampaignId(state)}`);
    await expect(page.getByRole('heading', { name: 'Campaign progress' })).toBeVisible();

    await page.getByRole('button', { name: 'Brief' }).click();
    await expect(page).toHaveURL(/step=brief/);
    await page.getByRole('button', { name: 'Budget plan' }).click();
    await expect(page).toHaveURL(/step=plan/);
    await page.getByRole('button', { name: 'Creatives' }).click();
    await expect(page).toHaveURL(/step=creatives/);
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await expect(page).toHaveURL(/step=meta/);
    await expect(page.getByRole('heading', { name: 'Meta ad account' })).toBeVisible();
    await page.getByRole('button', { name: 'Live' }).click();
    await expect(page).toHaveURL(/step=live/);
  });

  test('history: the facts with their source, run 1 with its campaign, and Start a new chat', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto('/app/history');
    await expect(pageHeading(page, 'Knowledge and history')).toBeVisible();
    const facts = page.getByRole('region', { name: 'What Alias knows about your business' });
    await expect(facts.getByText('Delivers in Dhanmondi, Mohammadpur and Lalmatia.')).toBeVisible();
    await expect(facts.getByText('From your chat')).toBeVisible();
    await expect(facts.getByText('From your campaign')).toHaveCount(2);
    const runs = page.getByRole('region', { name: 'Your runs' });
    await expect(runs.getByRole('heading', { name: 'Run 1' })).toBeVisible();
    await expect(runs.getByRole('link', { name: CAMPAIGN })).toBeVisible();

    await page.getByRole('link', { name: 'Start a new chat' }).click();
    await expect(page).toHaveURL('/app/chat');
  });
});

test.describe('edge cases', () => {
  test('no next-run recommendations or staff findings reach the client (D14)', async ({ page }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto(`/app/campaigns/${storyCampaignId(state)}`);
    await expect(tile(page, 'Messages')).toHaveText('214');
    await expect(page.getByText('For the next run')).toHaveCount(0);
    await expect(page.getByText('Show ads in the evening only.')).toHaveCount(0);
    await expect(page.getByText('Cookie box ads got more clicks')).toHaveCount(0);
  });

  test('Farzana on Kanchan Catering sees empty states, none of Kanchan Bake House', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', {
      persona: 'farzana',
      organisationId: ORGANISATIONS.kanchanCatering,
    });
    const empties: [string, string][] = [
      [`/app/campaigns?org=${ORGANISATIONS.kanchanCatering}&step=brief`, 'Nothing here yet'],
      [`/app/campaigns?org=${ORGANISATIONS.kanchanCatering}&step=plan`, 'Nothing here yet'],
      [`/app/campaigns?org=${ORGANISATIONS.kanchanCatering}&step=creatives`, 'Nothing here yet'],
      ['/app/history', 'No campaigns yet'],
    ];
    for (const [path, text] of empties) {
      await page.goto(path);
      await expect(page.getByText(text, { exact: true })).toBeVisible();
      await expect(page.getByRole('main')).not.toContainText('Kanchan Bake House');
      await expect(page.getByRole('main')).not.toContainText('৳28,450');
    }
  });

  test('a live campaign before its results: "no results yet"', async ({ page }) => {
    // No checkpoint has a live campaign without results (`results_in` records them): take
    // `results_in` and remove the story campaign's results, as it was while it ran.
    const results = buildCheckpoint('results_in');
    const campaignId = storyCampaignId(results);
    const live: DemoState = {
      ...results,
      campaignMetrics: results.campaignMetrics.filter((m) => m.campaignId !== campaignId),
      insights: results.insights.filter((insight) => insight.campaignId !== campaignId),
    };
    await seedDemo(page, live, 'farzana');
    await page.goto(`/app/campaigns/${campaignId}`);
    await expect(page.getByText('Results come in as your campaign runs.')).toBeVisible();
    await expect(page.getByText('Still running')).toBeVisible();
    await expect(page.getByRole('region', { name: 'What Alias learned' })).toHaveCount(0);
  });

  test('at 375px the campaign and history don’t scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto(`/app/campaigns/${storyCampaignId(state)}`);
    await expect(tile(page, 'Messages')).toHaveText('214');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await page.goto('/app/history');
    await expect(page.getByRole('heading', { name: 'Run 1' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
      for (const path of [
        '/app/campaigns',
        `/app/campaigns/${storyCampaignId(state)}`,
        '/app/history',
      ]) {
        await page.goto(path);
        await expect(
          page
            .getByRole('link', { name: 'Kanchan Bake House', exact: true })
            .or(page.getByRole('link', { name: CAMPAIGN }))
            .or(tile(page, 'Messages')),
        ).not.toHaveCount(0);
        await expectNoAxeViolations(page);
      }
    });
  }
});

test.describe('error cases', () => {
  test('an unknown campaign id: Page not found', async ({ page }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto('/app/campaigns/campaign-404');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
  });
});
