'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ReactNode } from 'react';

/**
 * Light and dark themes from the same tokens. next-themes puts `.dark` on <html>, follows the
 * system setting until the user picks a theme, remembers the choice in localStorage, and runs a
 * small inline script before paint so the page never flashes the wrong theme.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
