import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import {
  horizontalOverflow,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  WCAG_22_AA,
} from './support';

const openTrigger = (page: Page) => page.getByRole('button', { name: 'Open chat with Alias' });
const chatDialog = (page: Page) => page.getByRole('dialog', { name: 'Chat with Alias' });

test.describe('happy paths', () => {
  test('opens the mini chat on /app/plan, sends a message, and Open full chat goes to /app/chat', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto('/app/plan');

    await openTrigger(page).click();
    const dialog = chatDialog(page);
    await expect(dialog).toBeVisible();

    const composer = dialog.getByRole('textbox', { name: 'Message Alias' });
    await composer.fill('Can we check the Eid timing?');
    await dialog.getByRole('button', { name: 'Send' }).click();

    await expect(dialog.getByText('Can we check the Eid timing?')).toBeVisible();
    await expect(dialog.getByRole('log')).toContainText('Alias');

    await dialog.getByRole('link', { name: 'Open full chat' }).click();
    await expect(page).toHaveURL('/app/chat');
    await expect(pageHeading(page, 'Chat')).toBeVisible();
    await expect(page.getByText('Can we check the Eid timing?')).toBeVisible();
  });

  test('Close button closes the mini chat, hides launcher while open, and returns focus to the trigger', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');

    await openTrigger(page).click();
    await expect(chatDialog(page)).toBeVisible();
    await expect(openTrigger(page)).toHaveCount(0);

    await chatDialog(page).getByRole('button', { name: 'Close chat' }).click();
    await expect(chatDialog(page)).toHaveCount(0);
    await expect(openTrigger(page)).toBeFocused();
  });

  test('Move to the left and Move to the right reposition the floating chat without dragging', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');

    await openTrigger(page).click();
    const dialog = chatDialog(page);
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Move to the left' }).click();
    const leftDialogBox = await dialog.boundingBox();
    expect(leftDialogBox).not.toBeNull();
    if (leftDialogBox) expect(leftDialogBox.x).toBeLessThan(100);

    await dialog.getByRole('button', { name: 'Close chat' }).click();
    const leftTriggerBox = await openTrigger(page).boundingBox();
    expect(leftTriggerBox).not.toBeNull();
    if (leftTriggerBox) expect(leftTriggerBox.x).toBeLessThan(100);

    await openTrigger(page).click();
    await dialog.getByRole('button', { name: 'Move to the right' }).click();
    const rightDialogBox = await dialog.boundingBox();
    expect(rightDialogBox).not.toBeNull();
    if (rightDialogBox) expect(rightDialogBox.x).toBeGreaterThan(500);

    await dialog.getByRole('button', { name: 'Close chat' }).click();
    const rightTriggerBox = await openTrigger(page).boundingBox();
    expect(rightTriggerBox).not.toBeNull();
    if (rightTriggerBox) expect(rightTriggerBox.x).toBeGreaterThan(800);
  });
});

test.describe('edge cases', () => {
  test('button is hidden on /app/chat and absent on /admin and /', async ({ page, context }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app/chat');
    await expect(pageHeading(page, 'Chat')).toBeVisible();
    await expect(openTrigger(page)).toHaveCount(0);

    await page.goto('/');
    await expect(openTrigger(page)).toHaveCount(0);

    const staffPage = await context.newPage();
    await prepareDemo(staffPage, 'tanvir');
    await staffPage.goto('/admin');
    await expect(pageHeading(staffPage, 'Dashboard')).toBeVisible();
    await expect(openTrigger(staffPage)).toHaveCount(0);

    await staffPage.goto('/admin/inbox');
    await expect(pageHeading(staffPage, 'Inbox')).toBeVisible();
    await expect(openTrigger(staffPage)).toHaveCount(0);
  });

  test('dragging moves the button, does not open the panel, and persists after reload', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');

    const trigger = openTrigger(page);
    const before = await trigger.boundingBox();
    expect(before).not.toBeNull();
    if (!before) return;

    const startX = before.x + before.width / 2;
    const startY = before.y + before.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(80, 120, { steps: 10 });
    await page.mouse.up();

    // Dragging must not open the panel.
    await expect(chatDialog(page)).toHaveCount(0);

    const after = await trigger.boundingBox();
    expect(after).not.toBeNull();
    if (after) {
      expect(after.x).toBeLessThan(200);
      expect(after.y).toBeLessThan(250);
    }

    await page.reload();
    await expect(trigger).toBeVisible();
    const afterReload = await trigger.boundingBox();
    expect(afterReload).not.toBeNull();
    if (afterReload) {
      expect(afterReload.x).toBeLessThan(200);
      expect(afterReload.y).toBeLessThan(250);
      expect(afterReload.x).toBeGreaterThanOrEqual(16);
      expect(afterReload.y).toBeGreaterThanOrEqual(16);
    }
  });

  test('Escape inside the composer closes the panel and returns focus to the button', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto('/app/plan');

    await openTrigger(page).click();
    const composer = chatDialog(page).getByRole('textbox', { name: 'Message Alias' });
    await composer.click();
    await page.keyboard.press('Escape');

    await expect(chatDialog(page)).toHaveCount(0);
    await expect(openTrigger(page)).toBeFocused();
  });

  test('a long conversation at results_in actually scrolls inside the floating dialog', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto('/app');

    await openTrigger(page).click();
    const dialog = chatDialog(page);
    await expect(dialog).toBeVisible();

    const scrollRegion = dialog.locator('[tabindex="0"]');
    await expect(scrollRegion).toBeVisible();
    const metrics = await scrollRegion.evaluate((el) => {
      const before = el.scrollTop;
      el.scrollTop = 0;
      const atTop = el.scrollTop;
      el.scrollTop = el.scrollHeight;
      const atBottom = el.scrollTop;
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        before,
        atTop,
        atBottom,
      };
    });
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    expect(metrics.atBottom).toBeGreaterThan(metrics.atTop);
  });

  test('ApproveDialog (z-50) layers above the floating chat panel and trigger (z-40)', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto('/app/brief');

    const triggerZ = await openTrigger(page).evaluate((el) => Number(getComputedStyle(el).zIndex));
    await openTrigger(page).click();
    const floating = chatDialog(page);
    await expect(floating).toBeVisible();
    const floatingZ = await floating.evaluate((el) => Number(getComputedStyle(el).zIndex));

    await page.getByRole('button', { name: 'Approve' }).click();
    const approveModal = page.getByRole('dialog', { name: 'Approve your brief?' });
    await expect(approveModal).toBeVisible();

    const modalZ = await approveModal.evaluate((el) => Number(getComputedStyle(el).zIndex));
    expect(triggerZ).toBe(40);
    expect(floatingZ).toBe(40);
    expect(modalZ).toBeGreaterThan(floatingZ);
  });

  test('at 375px the open panel fits the screen with no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    await page.goto('/app');

    await openTrigger(page).click();
    await expect(chatDialog(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on a long conversation in ${theme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
      await page.goto('/app');

      await openTrigger(page).click();
      await expect(chatDialog(page)).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});

test.describe('error cases', () => {
  test('signed out on /app/plan goes to /sign-in without showing the floating button', async ({
    page,
  }) => {
    await page.goto('/app/plan');
    await expect(page).toHaveURL('/sign-in');
    await expect(openTrigger(page)).toHaveCount(0);
  });

  test('an organisation with no conversation yet shows the empty state and no composer', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'farzana' });
    await page.goto('/app');

    await openTrigger(page).click();
    const dialog = chatDialog(page);
    await expect(dialog.getByText('Your conversation with Alias will appear here')).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Message Alias' })).toHaveCount(0);
  });

  test('blocked localStorage still renders the button at the default position and allows dragging', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('storage blocked');
        },
      });
    });
    await page.goto('/app');

    const trigger = openTrigger(page);
    await expect(trigger).toBeVisible();
    const before = await trigger.boundingBox();
    expect(before).not.toBeNull();
    if (!before) return;

    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.mouse.move(100, 140, { steps: 8 });
    await page.mouse.up();

    const after = await trigger.boundingBox();
    expect(after).not.toBeNull();
    if (after) expect(after.x).toBeLessThan(200);
  });
});
