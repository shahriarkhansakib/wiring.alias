import { parse, wcagContrast } from 'culori';

export type ThemeName = 'light' | 'dark';

/** The CSS selector that holds each theme's tokens in src/styles/tokens.css. */
const THEME_SELECTORS: Record<ThemeName, string> = {
  light: ':root',
  dark: '.dark',
};

/**
 * Reads the custom properties (`--name: value;`) declared directly in one top-level rule, such as
 * `:root { … }`. Token blocks hold only declarations, so finding the closing `}` is enough.
 */
function readBlock(css: string, selector: string): Map<string, string> {
  const start = css.search(new RegExp(`(^|\\n)${selector.replace('.', '\\.')}\\s*\\{`));
  if (start === -1) throw new Error(`The token CSS has no "${selector}" block.`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const body = css.slice(open + 1, close).replace(/\/\*[\s\S]*?\*\//g, '');

  const tokens = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    if (name && value) tokens.set(name, value.trim());
  }
  return tokens;
}

/** The tokens of both themes, keyed by token name without the leading `--`. */
export function readThemeTokens(css: string): Record<ThemeName, Map<string, string>> {
  return {
    light: readBlock(css, THEME_SELECTORS.light),
    dark: readBlock(css, THEME_SELECTORS.dark),
  };
}

/**
 * Looks up a colour token and parses it. Throws a message naming the token and the theme when the
 * token is missing or its value is not a colour, so a broken token never passes silently.
 */
export function colourToken(tokens: Map<string, string>, theme: ThemeName, name: string) {
  const value = tokens.get(name);
  if (value === undefined) {
    throw new Error(`Token "--${name}" is missing from the ${theme} theme.`);
  }
  const colour = parse(value);
  if (colour === undefined) {
    throw new Error(`Token "--${name}" in the ${theme} theme is not a colour: "${value}".`);
  }
  return colour;
}

/** Like colourToken, but also rejects translucent colours, whose contrast depends on what is behind. */
function opaqueColourToken(tokens: Map<string, string>, theme: ThemeName, name: string) {
  const colour = colourToken(tokens, theme, name);
  if ((colour.alpha ?? 1) < 1) {
    throw new Error(
      `Token "--${name}" in the ${theme} theme is translucent, so its contrast cannot be checked.`,
    );
  }
  return colour;
}

/** WCAG 2 contrast ratio between two opaque tokens of one theme (1 to 21). */
export function contrastRatio(
  tokens: Map<string, string>,
  theme: ThemeName,
  foreground: string,
  background: string,
): number {
  return wcagContrast(
    opaqueColourToken(tokens, theme, foreground),
    opaqueColourToken(tokens, theme, background),
  );
}
