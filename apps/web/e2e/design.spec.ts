import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const PAGES = ['/', '/design'] as const;
const THEMES = ['light', 'dark'] as const;

/** axe rule tags for WCAG 2.0, 2.1 and 2.2, levels A and AA. */
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Opens a page in one theme (through the system setting) and waits until React has hydrated. */
async function openInTheme(page: Page, path: string, theme: (typeof THEMES)[number]) {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(path);
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
}

test.describe('happy paths', () => {
  test('/design shows every section', async ({ page }) => {
    await page.goto('/design');
    await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();
    for (const section of [
      'Colour tokens',
      'Type',
      'Radius and shadows',
      'Button',
      'Input and Label',
      'Card',
      'Badge',
      'Form controls',
      'Navigation',
      'Overlays and feedback',
      'Data display',
      'Chat',
      'Chat composer',
      'Status and progress',
      'Money',
      'Empty, loading and error states',
    ]) {
      await expect(
        page.getByRole('heading', { level: 2, name: section, exact: true }),
      ).toBeVisible();
    }
  });

  test('/design is kept out of search engines', async ({ page }) => {
    await page.goto('/design');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });
});

test.describe('edge cases', () => {
  for (const path of PAGES) {
    test(`${path} has no horizontal scroll at 375px wide`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(path);
      await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('the taka sign is drawn with Noto Sans Bengali and the digits with Geist', async ({
    page,
  }) => {
    await page.goto('/design');
    const money = page.getByTestId('money-sample');
    await expect(money).toHaveText('৳1,250.00');
    // Load the Bengali face for the taka sign explicitly, so the check never races the font load.
    // Load it by its own family, not the whole font stack: document.fonts.load() rejects if any
    // face in the stack fails, and Geist's fallback face is `local(Arial)`, which Linux CI lacks.
    await money.evaluate(async (element) => {
      const bengaliFamily = getComputedStyle(element)
        .getPropertyValue('--font-bengali-source')
        .trim();
      if (!bengaliFamily) throw new Error('--font-bengali-source is not set on the page.');
      await document.fonts.load(`600 24px ${bengaliFamily}`, '৳');
    });

    // Chromium's DevTools protocol reports the font files that actually drew the node's text.
    // Family names come from the font files, not from next/font's hashed CSS names.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: '[data-testid="money-sample"]',
    });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });

    const families = fonts.map(({ familyName }) => familyName);
    expect(families.some((name) => /^Noto Sans Bengali/.test(name))).toBe(true);
    expect(families.some((name) => /^Geist/.test(name))).toBe(true);
    // Nothing else: no system font stepped in for any character.
    expect(families.filter((name) => !/^(Noto Sans Bengali|Geist)/.test(name))).toEqual([]);
    const noto = fonts.find(({ familyName }) => /^Noto Sans Bengali/.test(familyName));
    expect(noto?.glyphCount).toBe(1);
    await cdp.detach();
  });

  test('the token values on /design follow a theme change made with the toggle', async ({
    page,
  }) => {
    await openInTheme(page, '/design', 'light');
    const background = page.getByTestId('token-value-background');
    await expect(background).not.toHaveText('');
    const lightValue = await background.textContent();

    await page
      .locator('label')
      .filter({ has: page.getByRole('radio', { name: 'Dark' }) })
      .click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(background).not.toHaveText(lightValue ?? '');
  });
});

test.describe('error cases', () => {
  for (const path of PAGES) {
    // Runs against the production build, which logs real errors (failed hydration included) but
    // not React's development-only warnings; those were checked by hand under `pnpm dev`.
    test(`${path} logs no console errors or warnings in the production build`, async ({ page }) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
          problems.push(`${message.type()}: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

      for (const theme of THEMES) {
        await openInTheme(page, path, theme);
      }
      expect(problems).toEqual([]);
    });

    test(`${path} makes no request outside localhost (fonts are self-hosted)`, async ({ page }) => {
      const external: string[] = [];
      page.on('request', (request) => {
        const { protocol, hostname } = new URL(request.url());
        if (protocol.startsWith('http') && hostname !== 'localhost') external.push(request.url());
      });
      await openInTheme(page, path, 'light');
      await page.evaluate(() => document.fonts.ready);
      expect(external).toEqual([]);
    });

    for (const theme of THEMES) {
      test(`axe finds no WCAG 2.2 AA violations on ${path} in the ${theme} theme`, async ({
        page,
      }) => {
        await openInTheme(page, path, theme);
        const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
        const summary = results.violations.map(
          ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
        );
        expect(summary).toEqual([]);
      });
    }
  }

  // Dialog and Sheet render in a portal and make the rest of the page inert, so scan them open.
  for (const theme of THEMES) {
    for (const overlay of [
      { trigger: 'Approve brief', name: 'Approve this brief?' },
      { trigger: 'Open menu', name: 'Menu' },
    ]) {
      test(`axe finds no WCAG 2.2 AA violations with "${overlay.name}" open in the ${theme} theme`, async ({
        page,
      }) => {
        await openInTheme(page, '/design', theme);
        await page.getByRole('button', { name: overlay.trigger }).click();
        const dialog = page.getByRole('dialog', { name: overlay.name });
        await expect(dialog).toBeVisible();
        // Wait for the open animation to finish, so axe measures final colours.
        await dialog.evaluate((element) =>
          Promise.all(element.getAnimations().map((animation) => animation.finished)),
        );
        const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
        const summary = results.violations.map(
          ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
        );
        expect(summary).toEqual([]);
      });
    }
  }
});
