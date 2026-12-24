import { type APIResponse, expect, test } from '@playwright/test';

function expectStandardHeaders(response: APIResponse) {
  const headers = response.headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toContain('camera=()');
  expect(headers['strict-transport-security']).toContain('max-age=');
  expect(headers['x-powered-by']).toBeUndefined();
}

test.describe('happy paths', () => {
  for (const path of ['/', '/sign-in']) {
    test(`${path} carries the standard headers and loads without policy errors`, async ({
      page,
    }) => {
      const violations: string[] = [];
      page.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) violations.push(message.text());
      });

      expectStandardHeaders(await page.request.get(path));
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(violations).toEqual([]);
    });
  }
});

test.describe('edge cases', () => {
  test('an API response has them next to its own headers', async ({ request }) => {
    const response = await request.get('/api/health');
    expectStandardHeaders(response);
    expect(response.headers()['x-request-id']).toBeTruthy();
  });
});

test.describe('error cases', () => {
  test('a page and an API route that do not exist have them too', async ({ request }) => {
    for (const path of ['/no-such-page', '/api/v1/no-such-route']) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(404);
      expectStandardHeaders(response);
    }
  });
});
