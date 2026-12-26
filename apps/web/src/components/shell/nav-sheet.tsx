'use client';

import { Menu } from 'lucide-react';
import { useState } from 'react';
import { ThemeToggle } from '@/components/theme-toggle';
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
  /** Hides the trigger where the shell shows its navigation inline (`md:hidden`). */
  className?: string;
};

/** A shell's navigation on small screens: a menu button opening a `Sheet` from the left, with the theme
 * toggle at the bottom. */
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
            {items.map((item) => {
              if (item.children?.length) {
                const groupId = `nav-group-${item.href.replace(/\W+/g, '-')}`;
                const Icon = item.icon;
                return (
                  <li key={item.href} className="mt-2 flex flex-col gap-1">
                    <p
                      id={groupId}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-muted-foreground"
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {item.label}
                    </p>
                    <ul aria-labelledby={groupId} className="flex flex-col gap-1 pl-4">
                      {item.children.map((child) => (
                        <li key={child.href}>
                          <NavLink item={child} layout="list" onNavigate={() => setOpen(false)} />
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              }
              return (
                <li key={item.href}>
                  {/* A link closes the Sheet; the new page takes over from there. */}
                  <NavLink item={item} layout="list" onNavigate={() => setOpen(false)} />
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-auto p-4">
          <ThemeToggle />
        </div>
      </SheetContent>
    </Sheet>
  );
}
