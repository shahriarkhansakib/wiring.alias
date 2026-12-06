import { expect, type Page, test } from '@playwright/test';

/** Opens /design and waits until React has hydrated (the theme toggle reflects the setting). */
async function openDesign(page: Page) {
  await page.goto('/design');
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
}

/** The sample conversation in one view ("Client view" or "Staff view"). */
function chatView(page: Page, view: 'Client view' | 'Staff view') {
  return page
    .locator('div')
    .filter({ has: page.getByRole('heading', { level: 3, name: view }) })
    .last();
}

test.describe('happy paths', () => {
  test('every approval status shows its label and an icon, and none uses amber', async ({
    page,
  }) => {
    await openDesign(page);
    const section = page.locator('#status');
    for (const label of [
      'Draft',
      'Staff review',
      'Client review',
      'Changes requested',
      'Approved',
    ]) {
      const badge = section.locator('[data-status]').filter({ hasText: label });
      await expect(badge).toBeVisible();
      await expect(badge.locator('svg')).toHaveCount(1);
      await expect(badge).not.toHaveAttribute('data-variant', 'primary');
    }
  });

  test('a server-rendered link can wear the Button styles', async ({ page }) => {
    await openDesign(page);
    const link = page.getByRole('link', { name: 'Back to Button' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', '#buttons');
  });

  test('Dialog opens from its trigger and closes with its close button', async ({ page }) => {
    await openDesign(page);
    await page.getByRole('button', { name: 'Approve brief' }).click();
    const dialog = page.getByRole('dialog', { name: 'Approve this brief?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('Switch toggles with Space', async ({ page }) => {
    await openDesign(page);
    const toggle = page.getByRole('switch', { name: 'AI handles this chat' });
    await toggle.focus();
    await expect(toggle).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(toggle).toBeChecked();
  });

  test('a toast appears after its trigger, inside the notifications live region', async ({
    page,
  }) => {
    await openDesign(page);
    await page.getByRole('button', { name: 'Show toast' }).click();
    const region = page.getByRole('region', { name: /Notifications/ });
    await expect(region.getByText('Brief approved')).toBeVisible();
    await expect(region).toHaveAttribute('aria-live', 'polite');
  });

  test('Tooltip appears on keyboard focus', async ({ page }) => {
    await openDesign(page);
    await page.getByRole('button', { name: 'Approve brief' }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Help' })).toBeFocused();
    await expect(page.getByRole('tooltip')).toHaveText('Briefs need staff approval first');
  });

  test('Tabs, DropdownMenu and Select move with the arrow keys', async ({ page }) => {
    await openDesign(page);
    await page.getByRole('tab', { name: 'Briefs' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Budget plans' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Budget plans' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await page.getByRole('button', { name: 'Row actions' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'View' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Row actions' })).toBeFocused();

    await page.getByRole('combobox', { name: 'Status' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Draft' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Staff review' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('combobox', { name: 'Status' })).toHaveText(/Staff review/);
  });

  test('the same client message sits at the end in the client view and the start in the staff view', async ({
    page,
  }) => {
    await openDesign(page);
    const message = '[data-author="client"]';
    await expect(chatView(page, 'Client view').locator(message)).toHaveAttribute(
      'data-side',
      'end',
    );
    await expect(chatView(page, 'Staff view').locator(message)).toHaveAttribute(
      'data-side',
      'start',
    );
    await expect(chatView(page, 'Staff view').locator('[data-author="ai"]')).toHaveAttribute(
      'data-side',
      'end',
    );
  });
});

test.describe('edge cases', () => {
  test.describe('at 375px wide', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('the long URL stays inside its column and the Table scrolls inside its wrapper', async ({
      page,
    }) => {
      await openDesign(page);
      const view = chatView(page, 'Client view');
      const viewBox = await view.boundingBox();
      const bubble = view.getByText(/^https:\/\/example\.com/);
      const bubbleBox = await bubble.boundingBox();
      expect(viewBox && bubbleBox).toBeTruthy();
      if (!viewBox || !bubbleBox) return;
      expect(bubbleBox.x + bubbleBox.width).toBeLessThanOrEqual(viewBox.x + viewBox.width);

      const wrapper = page.locator('[data-slot="table-container"]');
      const scrolls = await wrapper.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      );
      expect(scrolls).toBe(true);
      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(pageOverflow).toBeLessThanOrEqual(0);
    });
  });

  test('Stepper marks the first, a middle, the last and no step as current', async ({ page }) => {
    await openDesign(page);
    const expected = {
      stepperFirst: { current: 'Brief', completed: 0 },
      stepperMiddle: { current: 'Budget plan', completed: 1 },
      stepperLast: { current: 'Launch', completed: 3 },
      stepperDone: { current: null, completed: 4 },
    } as const;
    for (const [id, { current, completed }] of Object.entries(expected)) {
      const stepper = page.getByTestId(id);
      const currentStep = stepper.locator('[aria-current="step"]');
      if (current) await expect(currentStep).toContainText(current);
      else await expect(currentStep).toHaveCount(0);
      await expect(stepper.getByText('(completed)')).toHaveCount(completed);
    }
  });

  test('TypingIndicator does not animate under prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesign(page);
    const indicator = page.getByRole('status').filter({ hasText: 'Alias is typing…' }).first();
    await expect(indicator).toBeVisible();
    const animations = await indicator.evaluate((element) =>
      [...element.querySelectorAll('span span')].map((dot) => getComputedStyle(dot).animationName),
    );
    expect(animations).toEqual(['none', 'none', 'none']);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`toasts follow the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openDesign(page);
      await page.getByRole('button', { name: 'Show toast' }).click();
      await expect(page.locator('[data-sonner-toaster]')).toHaveAttribute(
        'data-sonner-theme',
        theme,
      );
    });
  }

  test.describe('in a browser outside Bangladesh', () => {
    test.use({ timezoneId: 'America/New_York' });

    test('chat times show Dhaka time, the same as the server, with no hydration error', async ({
      page,
    }) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await openDesign(page);
      // 09:05 UTC is 3:05 PM in Dhaka (UTC+6) and 5:05 AM in New York.
      const time = chatView(page, 'Client view').locator('time[datetime="2026-03-14T09:05:00Z"]');
      await expect(time).toHaveText(/^3:05\sPM$/);
      expect(problems).toEqual([]);
    });
  });
});

test.describe('error cases', () => {
  for (const overlay of [
    { trigger: 'Approve brief', name: 'Approve this brief?' },
    { trigger: 'Open menu', name: 'Menu' },
  ]) {
    test(`"${overlay.name}" traps focus, closes with Esc and returns focus to its trigger`, async ({
      page,
    }) => {
      await openDesign(page);
      const trigger = page.getByRole('button', { name: overlay.trigger });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: overlay.name });
      await expect(dialog).toBeVisible();
      for (let step = 0; step < 8; step += 1) {
        await page.keyboard.press('Tab');
        expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(
          true,
        );
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }

  test('a loading Button keeps focus and ignores clicks and Enter', async ({ page }) => {
    await openDesign(page);
    const button = page.getByRole('button', { name: 'Save brief' });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await button.focus();
    await expect(button).toBeFocused();
    // `force`: Playwright waits for an aria-disabled button to become enabled; click it anyway.
    await button.click({ force: true });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await expect(button).toBeFocused();
    await expect(page.getByTestId('loading-button-clicks')).toHaveText('Clicked 0 times');
  });

  test('a link in the Sheet closes it and leaves the page at the linked section', async ({
    page,
  }) => {
    await openDesign(page);
    await page.getByRole('button', { name: 'Open menu' }).click();
    const sheet = page.getByRole('dialog', { name: 'Menu' });
    await sheet.getByRole('link', { name: 'Chat' }).click();
    await expect(sheet).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Chat', exact: true }),
    ).toBeInViewport();
  });

  test("ErrorState's retry button calls onRetry once per click", async ({ page }) => {
    await openDesign(page);
    const retries = page.getByTestId('retry-count');
    await expect(retries).toHaveText('Retried 0 times');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(retries).toHaveText('Retried 1 time');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(retries).toHaveText('Retried 2 times');
    await expect(
      page.getByRole('alert').filter({ hasText: "We couldn't load your briefs." }),
    ).toBeVisible();
  });
});
