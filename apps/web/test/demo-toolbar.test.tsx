import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { DemoToolbar } from '../src/components/demo-toolbar/demo-toolbar';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

/** The toolbar's HTML as the server renders it under the given `NODE_ENV`. */
function render(nodeEnv: string): string {
  vi.stubEnv('NODE_ENV', nodeEnv);
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="Asia/Dhaka" messages={messages}>
      <DemoToolbar />
    </NextIntlClientProvider>,
  );
}

const THEME = messages.themeToggle.legend;
const { checkpoint, reset, skip, designSystem, hide } = messages.demoToolbar;
const DEMO_CONTROLS = [checkpoint, reset, skip, designSystem, hide];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('DemoToolbar', () => {
  describe('happy paths', () => {
    it('shows every demo control and the theme toggle in development', () => {
      const html = render('development');
      for (const text of [...DEMO_CONTROLS, THEME]) expect(html).toContain(text);
    });

    it('shows only the theme toggle in production', () => {
      const html = render('production');
      expect(html).toContain(THEME);
      for (const text of DEMO_CONTROLS) expect(html).not.toContain(text);
    });
  });

  describe('edge cases', () => {
    it('treats any other environment as production, so a preview never shows the controls', () => {
      expect(render('test')).not.toContain(reset);
    });
  });

  describe('error cases', () => {
    it('hides the controls when NODE_ENV is empty', () => {
      expect(render('')).not.toContain(reset);
    });
  });
});
