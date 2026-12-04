import localFont from 'next/font/local';

/*
 * Self-hosted fonts. `geist` and next/font/local copy the font files into the build, so neither
 * the build nor the browser downloads fonts from another host. tokens.css builds the font stacks
 * from the CSS variables: --font-geist-sans, --font-geist-mono and --font-bengali-source.
 */
export { GeistMono as geistMono } from 'geist/font/mono';
export { GeistSans as geistSans } from 'geist/font/sans';

/**
 * Noto Sans Bengali (variable, Bengali subset only) for the taka sign `৳` that Geist lacks, and for
 * Bangla text later. The unicode-range (copied from the package's own `wght.css`) limits it to
 * Bengali characters, so the browser downloads it only when such a character is on the page.
 * No metric-adjusted fallback: that fallback would have no unicode-range and catch Latin text.
 */
// next/font/local needs a file path relative to this file; with pnpm, apps/web/node_modules holds
// a link to the package. If this moves to another repo, point the path at that repo's copy.
export const notoSansBengali = localFont({
  src: '../../node_modules/@fontsource-variable/noto-sans-bengali/files/noto-sans-bengali-bengali-wght-normal.woff2',
  variable: '--font-bengali-source',
  weight: '100 900',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1',
    },
  ],
});
