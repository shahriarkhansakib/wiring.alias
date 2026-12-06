import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/site-header';

/** The public pages (`/`, `/chat`, `/sign-in`): the slim site header above each page. */
export default function MarketingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <SiteHeader />
      {children}
    </>
  );
}
