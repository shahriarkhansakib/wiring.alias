import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { differenceCiede2000 } from 'culori';
import { describe, expect, it } from 'vitest';
import { colourToken, contrastRatio, readThemeTokens, type ThemeName } from './css-tokens';

const TOKENS_FILE = fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url));
const themes = readThemeTokens(readFileSync(TOKENS_FILE, 'utf8'));
const THEME_NAMES: ThemeName[] = ['light', 'dark'];

/** WCAG 2.2 AA: 4.5:1 for body text (1.4.3), 3:1 for focus rings and control outlines (1.4.11). */
const TEXT = 4.5;
const NON_TEXT = 3;

/** [foreground token, background token] pairs for body text. */
const TEXT_PAIRS: [string, string][] = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['destructive-foreground', 'destructive'],
  ['success-foreground', 'success'],
  ['warning-foreground', 'warning'],
  ['info-foreground', 'info'],
  ['link', 'background'],
  ['link', 'card'],
  // Error messages (invalid input) use `text-destructive` on the page and on cards.
  ['destructive', 'background'],
  ['destructive', 'card'],
  // Inbox per-channel text and icons sit on background, card, accent (selected row), and muted (tabs).
  ['channel-website', 'background'],
  ['channel-website', 'card'],
  ['channel-website', 'accent'],
  ['channel-website', 'muted'],
  ['channel-whatsapp', 'background'],
  ['channel-whatsapp', 'card'],
  ['channel-whatsapp', 'accent'],
  ['channel-whatsapp', 'muted'],
  ['channel-messenger', 'background'],
  ['channel-messenger', 'card'],
  ['channel-messenger', 'accent'],
  ['channel-messenger', 'muted'],
  ['channel-instagram', 'background'],
  ['channel-instagram', 'card'],
  ['channel-instagram', 'accent'],
  ['channel-instagram', 'muted'],
];

/**
 * Pairs that are not text: the focus ring, input outlines, and Inbox channel avatar rings / active
 * tab underlines against the surfaces they sit on.
 */
const NON_TEXT_PAIRS: [string, string][] = [
  ['ring', 'background'],
  ['ring', 'card'],
  ['input', 'background'],
  ['input', 'card'],
  ['channel-website', 'background'],
  ['channel-website', 'card'],
  ['channel-website', 'accent'],
  ['channel-website', 'muted'],
  ['channel-whatsapp', 'background'],
  ['channel-whatsapp', 'card'],
  ['channel-whatsapp', 'accent'],
  ['channel-whatsapp', 'muted'],
  ['channel-messenger', 'background'],
  ['channel-messenger', 'card'],
  ['channel-messenger', 'accent'],
  ['channel-messenger', 'muted'],
  ['channel-instagram', 'background'],
  ['channel-instagram', 'card'],
  ['channel-instagram', 'accent'],
  ['channel-instagram', 'muted'],
];

describe('design token contrast (WCAG 2.2 AA)', () => {
  describe('happy paths', () => {
    for (const theme of THEME_NAMES) {
      for (const [foreground, background] of TEXT_PAIRS) {
        it(`${theme}: ${foreground} on ${background} is at least ${TEXT}:1`, () => {
          expect(
            contrastRatio(themes[theme], theme, foreground, background),
          ).toBeGreaterThanOrEqual(TEXT);
        });
      }
      for (const [foreground, background] of NON_TEXT_PAIRS) {
        it(`${theme}: ${foreground} against ${background} is at least ${NON_TEXT}:1`, () => {
          expect(
            contrastRatio(themes[theme], theme, foreground, background),
          ).toBeGreaterThanOrEqual(NON_TEXT);
        });
      }
      it(`${theme}: channel-messenger differs visibly from info (CIEDE2000 >= 8)`, () => {
        const deltaE = differenceCiede2000()(
          colourToken(themes[theme], theme, 'channel-messenger'),
          colourToken(themes[theme], theme, 'info'),
        );
        expect(deltaE).toBeGreaterThanOrEqual(8);
      });
      it(`${theme}: channel-website differs visibly from warning (CIEDE2000 >= 8)`, () => {
        const deltaE = differenceCiede2000()(
          colourToken(themes[theme], theme, 'channel-website'),
          colourToken(themes[theme], theme, 'warning'),
        );
        expect(deltaE).toBeGreaterThanOrEqual(8);
      });
    }
  });

  describe('edge cases', () => {
    // `secondary` is a button and badge fill with `secondary-foreground` text; none of the five
    // components puts muted text on it, so muted-foreground/secondary is not a pair (yet).
    for (const theme of THEME_NAMES) {
      for (const surface of ['background', 'card', 'muted']) {
        it(`${theme}: muted text on ${surface} still passes ${TEXT}:1`, () => {
          expect(
            contrastRatio(themes[theme], theme, 'muted-foreground', surface),
          ).toBeGreaterThanOrEqual(TEXT);
        });
      }
    }

    it('light: the darker amber focus ring passes 3:1 on the off-white background', () => {
      expect(contrastRatio(themes.light, 'light', 'ring', 'background')).toBeGreaterThanOrEqual(
        NON_TEXT,
      );
    });

    it('light: the amber fill itself is too light for text or rings, which is why ring and link differ', () => {
      expect(contrastRatio(themes.light, 'light', 'primary', 'background')).toBeLessThan(NON_TEXT);
      expect(themes.light.get('ring')).not.toBe(themes.light.get('primary'));
    });

    it('both themes declare exactly the same token names', () => {
      expect([...themes.dark.keys()].sort()).toEqual([...themes.light.keys()].sort());
    });
  });

  describe('error cases', () => {
    it('a missing token fails with a message naming the token and the theme', () => {
      const { light } = readThemeTokens(':root {\n  --background: oklch(1 0 0);\n}\n.dark {}');
      expect(() => contrastRatio(light, 'light', 'foreground', 'background')).toThrow(
        'Token "--foreground" is missing from the light theme.',
      );
    });

    it('an unparseable value fails with a message naming the token, the theme and the value', () => {
      const { dark } = readThemeTokens(':root {}\n.dark {\n  --ring: not-a-colour;\n}');
      expect(() => colourToken(dark, 'dark', 'ring')).toThrow(
        'Token "--ring" in the dark theme is not a colour: "not-a-colour".',
      );
    });

    it('a translucent token fails, because its contrast depends on what is behind it', () => {
      const { dark } = readThemeTokens(
        ':root {}\n.dark {\n  --ring: oklch(0.8 0.14 75 / 50%);\n  --card: oklch(0.2 0 0);\n}',
      );
      expect(() => contrastRatio(dark, 'dark', 'ring', 'card')).toThrow(
        'Token "--ring" in the dark theme is translucent, so its contrast cannot be checked.',
      );
    });

    it('a token file without a theme block fails with a message naming the selector', () => {
      expect(() => readThemeTokens(':root {}')).toThrow('The token CSS has no ".dark" block.');
    });
  });
});
