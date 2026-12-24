import { expect, type Page, test } from '@playwright/test';
import { horizontalOverflow, prepareDemo, waitForDemoReady } from './support';

// These specs run on a production build, where the demo toolbar (D10) is only a strip with the
// theme toggle. The development toolbar is covered by `test/demo-toolbar.test.tsx`.

const strip = (page: Page) => page.getByRole('region', { name: 'Appearance' });

async function expectNoDemoControls(page: Page, path: string) {
  await expect(page.getByRole('region', { name: 'Demo' }), path).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Checkpoint' }), path).toHaveCount(0);
  for (const name of ['Reset demo', 'Skip to results', 'Hide demo tools', 'Show demo tools']) {
    await expect(page.getByRole('button', { name }), `${name} on ${path}`).toHaveCount(0);
  }
  await expect(page.getByRole('link', { name: 'Design system' }), path).toHaveCount(0);
}

test.describe('happy paths', () => {
  test('a production build shows the theme toggle and no demo control on any kind of page', async ({
    page,
  }) => {
    await prepareDemo(page, 'nusrat');
    for (const path of ['/', '/sign-in', '/admin', '/no-such-page']) {
      await page.goto(path);
      await waitForDemoReady(page);
      await expect(strip(page).getByRole('radio', { name: 'System' }), path).toBeChecked();
      await expectNoDemoControls(page, path);
    }
  });
});

test.describe('edge cases', () => {
  test('a toolbar collapsed before this change still shows the theme toggle', async ({ page }) => {
    await page.addInitScript(() =>
      window.localStorage.setItem('alias-demo:toolbar-collapsed', 'true'),
    );
    await page.goto('/');
    await waitForDemoReady(page);
    await expect(strip(page).getByRole('radio', { name: 'System' })).toBeChecked();
  });

  test('at 375px the strip pushes the page down instead of covering it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await prepareDemo(page, 'farzana');
    for (const path of ['/', '/app/campaigns']) {
      await page.goto(path);
      await waitForDemoReady(page);
      const bar = await strip(page).boundingBox();
      const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
      expect(bar && heading && heading.y >= bar.y + bar.height, path).toBe(true);
      expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('error cases', () => {
  test('a blocked localStorage does not break the strip', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('blocked');
        },
      });
    });
    await page.goto('/');
    await waitForDemoReady(page);
    await expect(strip(page)).toBeVisible();
    await expectNoDemoControls(page, '/');
  });
});
