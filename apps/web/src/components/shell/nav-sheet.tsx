'use client';

import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { type NavItem, NavLink } from './nav-link';

type NavSheetProps = {
  items: NavItem[];
  /** The Sheet's title, description, trigger name and nav label, already translated. */
  title: string;
  description: string;
  openLabel: string;
  navLabel: string;
  /** Hides the trigger where the shell shows its navigation inline (`md:hidden`, `lg:hidden`). */
  className?: string;
};

/** A shell's navigation on small screens: a menu button opening a `Sheet` from the left. */
export function NavSheet({
  items,
  title,
  description,
  openLabel,
  navLabel,
  className,
}: NavSheetProps) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={openLabel} className={className}>
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <nav aria-label={navLabel} className="px-4">
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.href}>
                {/* A link closes the Sheet; the new page takes over from there. */}
                <NavLink item={item} layout="list" onNavigate={() => setOpen(false)} />
              </li>
            ))}
          </ul>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
