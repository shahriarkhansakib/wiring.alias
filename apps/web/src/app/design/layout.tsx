import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/site-header';

/** The internal style guide keeps the slim site header, like the public pages. */
export default function DesignLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <SiteHeader />
      {children}
    </>
  );
}
