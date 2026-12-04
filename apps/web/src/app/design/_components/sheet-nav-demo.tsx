'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

/** In-page links for the sample Sheet: some sections of this page (id and message key). */
const SHEET_LINKS = [
  { id: 'form-controls', key: 'formControls' },
  { id: 'navigation', key: 'navigation' },
  { id: 'overlays', key: 'overlays' },
  { id: 'data-display', key: 'dataDisplay' },
  { id: 'chat', key: 'chat' },
] as const;

/**
 * A Sheet with in-page links, the pattern for the client area's mobile navigation: each link
 * closes the Sheet and focus is not sent back to the trigger, so the page stays where the link
 * went. Closing any other way (Esc, the close button) still returns focus to the trigger.
 * A client component because it handles events.
 */
export function SheetNavDemo() {
  const t = useTranslations('design.navigation');
  const titles = useTranslations('design');
  /** Set when a link closes the Sheet, so the focus return is skipped only then. */
  const closedByLink = useRef(false);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">{t('sheetTrigger')}</Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        onCloseAutoFocus={(event) => {
          // After a link, keep the page where it went: focusing the trigger would scroll back up.
          if (closedByLink.current) event.preventDefault();
          closedByLink.current = false;
        }}
      >
        <SheetHeader>
          <SheetTitle>{t('sheetTitle')}</SheetTitle>
          <SheetDescription>{t('sheetDescription')}</SheetDescription>
        </SheetHeader>
        <nav className="flex flex-col gap-1 px-4">
          {SHEET_LINKS.map(({ id, key }) => (
            <SheetClose key={id} asChild>
              <a
                href={`#${id}`}
                onClick={() => {
                  closedByLink.current = true;
                }}
                className="rounded-md px-2 py-1.5 hover:bg-accent"
              >
                {titles(`${key}.title`)}
              </a>
            </SheetClose>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
