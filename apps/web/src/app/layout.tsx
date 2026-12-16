import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { DemoToolbar } from '@/components/demo-toolbar/demo-toolbar';
import { SessionProvider } from '@/components/session-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { geistMono, geistSans, notoSansBengali } from './fonts';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return {
    title: t('title'),
    description: t('description'),
  };
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const locale = await getLocale();

  return (
    // next-themes changes the class on <html> before React hydrates, so the attribute differs
    // between server and client on purpose; suppressHydrationWarning covers this element only.
    <html
      lang={locale}
      suppressHydrationWarning
      className={cn(geistSans.variable, geistMono.variable, notoSansBengali.variable)}
    >
      <body className="min-h-dvh">
        <NextIntlClientProvider>
          <ThemeProvider>
            <SessionProvider>
              <TooltipProvider>
                {/* On every page (D10); each layout below adds its own header. */}
                <DemoToolbar />
                {children}
              </TooltipProvider>
            </SessionProvider>
            {/* One toast region for the whole app; it follows the theme from ThemeProvider. */}
            <Toaster />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
