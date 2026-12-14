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

// The campaign and its insights for staff (`/admin/campaigns/[id]`, skeleton D), from
// `results_in`: the story's numbers exactly, the analysis and the next-run recommendations
// (staff only, D14), and Open client.

const CAMPAIGN = 'Kanchan Bake House: custom cakes and Eid cookie boxes';
const RECOMMENDATION = 'Stories ৳12,000, Facebook Feed ৳11,000, Instagram Feed ৳7,000';
const tile = (page: Page, label: string) =>
  page.getByRole('term').filter({ hasText: label }).locator('xpath=following-sibling::dd[1]');

test.describe('happy paths', () => {
  test('the story’s numbers exactly, the analysis and the recommendations', async ({ page }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto(`/admin/campaigns/${storyCampaignId(state)}`);
    await expect(pageHeading(page, CAMPAIGN)).toBeVisible();

    await expect(tile(page, 'Spend')).toHaveText('৳28,450.00');
    await expect(tile(page, 'Impressions')).toHaveText('182,400');
    await expect(tile(page, 'Clicks')).toHaveText('3,720');
    await expect(tile(page, 'Click-through rate (CTR)')).toHaveText('2.04%');
    await expect(tile(page, 'Cost per click (CPC)')).toHaveText('৳7.65');
    await expect(tile(page, 'Messages')).toHaveText('214');

    const analysis = page.getByRole('region', { name: 'Insights agent: analysis' });
    await expect(analysis).toContainText('Your ads started 214 message conversations');
    await expect(analysis).toContainText('Most orders came between 7 and 10 pm.');
    const recommendations = page.getByRole('region', { name: 'Next-run recommendations' });
    await expect(recommendations).toContainText(RECOMMENDATION);
    await expect(recommendations).toContainText('Staff only');

    await page.getByRole('link', { name: 'Back to campaign' }).click();
    await expect(page).toHaveURL(
      `/admin/campaign?client=${ORGANISATIONS.kanchanBakeHouse}&step=live`,
    );
  });

  test('campaign 4. Creatives shows stock images, serial Ad projects, Final Ad selection, edit, and drag reorder', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'tanvir' });
    await page.goto(`/admin/campaign?client=${ORGANISATIONS.kanchanBakeHouse}&step=creatives`);

    const boxes = page.getByRole('region', { name: 'Creative assets and final ad' });
    await expect(boxes.getByRole('heading', { name: 'Product' })).toBeVisible();
    await expect(boxes.getByRole('heading', { name: 'Background' })).toBeVisible();
    await expect(boxes.getByRole('heading', { name: 'Final Ad' })).toBeVisible();
    await expect(boxes.getByText('Taken from client brief')).toBeVisible();

    // Seeded Final Ad displays the first project initially.
    await expect(boxes.getByText('Birthday Cake Launch')).toBeVisible();

    // Clicking the second project selects it as Final Ad.
    const projects = page.getByRole('region', { name: 'Ad projects' });
    await projects.getByRole('button', { name: 'Select Eid Cookie Gift Box as final ad' }).click();
    await expect(
      boxes.getByText('Gift-wrapped Eid cookie boxes for family and friends.'),
    ).toBeVisible();

    // Edit the second project using the Edit button beside Delete.
    await projects.getByRole('button', { name: 'Edit Eid Cookie Gift Box' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit ad project' });
    await editDialog.getByLabel('Project name').fill('Eid Cookie Edited');
    await editDialog.getByRole('button', { name: 'Save' }).click();
    await expect(projects.getByText('Eid Cookie Edited')).toBeVisible();
    await expect(boxes.getByText('Eid Cookie Edited')).toBeVisible();

    // Drag the second project onto the first to reorder them.
    const firstCard = projects.locator('[data-project-id="board-project-1"]');
    const secondCard = projects.locator('[data-project-id="board-project-2"]');
    await secondCard.dragTo(firstCard);
    const secondBox = await secondCard.boundingBox();
    const firstBox = await firstCard.boundingBox();
    expect(secondBox).not.toBeNull();
    expect(firstBox).not.toBeNull();
    if (secondBox && firstBox) {
      expect(secondBox.x).toBeLessThan(firstBox.x);
    }

    // Add a new project and verify it sits to the left of + Add project, then delete it.
    await projects.getByRole('button', { name: 'Add project' }).click();
    const addDialog = page.getByRole('dialog', { name: 'Add ad project' });
    await addDialog.getByLabel('Project name').fill('Third Project');
    await addDialog.getByRole('button', { name: 'Save' }).click();
    const thirdBox = await projects.getByText('Third Project').boundingBox();
    const addBtnBox = await projects.getByRole('button', { name: 'Add project' }).boundingBox();
    if (thirdBox && addBtnBox) {
      expect(thirdBox.x).toBeLessThan(addBtnBox.x);
    }
    await projects.getByRole('button', { name: 'Delete Third Project' }).click();
    await expect(projects.getByText('Third Project')).toHaveCount(0);

    // Delete a product and a background image from the board.
    await boxes.getByRole('button', { name: 'Delete Custom Birthday Cake' }).click();
    await expect(boxes.getByText('Custom Birthday Cake')).toHaveCount(0);
    await boxes.getByRole('button', { name: 'Delete Pastel Bakery Counter' }).click();
    await expect(boxes.getByText('Pastel Bakery Counter')).toHaveCount(0);
  });
});

test.describe('edge cases', () => {
  test('"Use for next run" is a disabled control, labelled Coming later', async ({ page }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto(`/admin/campaigns/${storyCampaignId(state)}`);
    await expect(page.getByRole('button', { name: 'Use for next run' })).toBeDisabled();
    await expect(page.getByText('Coming later')).toBeVisible();
  });

  test('the client’s campaign page never shows the recommendations (D14)', async ({ page }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto(`/app/campaigns/${storyCampaignId(state)}`);
    await expect(page.getByRole('region', { name: 'What Alias learned' })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText(RECOMMENDATION);
    await expect(page.getByRole('main')).not.toContainText('Next-run recommendations');
  });

  test('a live campaign before its results: "no results yet", no insight', async ({ page }) => {
    const results = buildCheckpoint('results_in');
    const campaignId = storyCampaignId(results);
    const live: DemoState = {
      ...results,
      campaignMetrics: results.campaignMetrics.filter((m) => m.campaignId !== campaignId),
      insights: results.insights.filter((insight) => insight.campaignId !== campaignId),
    };
    await seedDemo(page, live, 'tanvir');
    await page.goto(`/admin/campaigns/${campaignId}`);
    await expect(page.getByText('Results come in as the campaign runs.')).toBeVisible();
    await expect(page.getByText('Still running')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Next-run recommendations' })).toHaveCount(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const state = await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
      await page.goto(`/admin/campaigns/${storyCampaignId(state)}`);
      await expect(tile(page, 'Messages')).toHaveText('214');
      await expectNoAxeViolations(page);
    });
  }

  test('at 375px mobile campaign 4. Creatives board has no horizontal overflow and passes axe', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto(`/admin/campaign?client=${ORGANISATIONS.kanchanBakeHouse}&step=creatives`);
    await expect(
      page
        .getByRole('region', { name: 'Creative assets and final ad' })
        .getByText('Birthday Cake Launch'),
    ).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page);
  });
});

test.describe('error cases', () => {
  test('an operator opening Shapla Weaves’ campaign sees "no access"', async ({ page }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await page.goto('/admin/campaigns/campaign-shapla-1');
    await expect(page.getByText("You don't have access to this client")).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Shapla');
  });

  test('an unknown campaign id shows "Page not found"', async ({ page }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/campaigns/campaign-404');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
  });

  test('blank project name shows validation error in Add ad project modal', async ({ page }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto(`/admin/campaign?client=${ORGANISATIONS.kanchanBakeHouse}&step=creatives`);
    await page.getByRole('button', { name: 'Add project' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add ad project' });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Enter a project name.');
  });
});
