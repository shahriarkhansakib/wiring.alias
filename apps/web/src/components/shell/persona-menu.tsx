'use client';

import { ChevronsUpDown, LogOut, Settings } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getSession, signOut } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';

type PersonaMenuProps = {
  /** Renders the persona's name and role alongside the avatar (used in the expanded sidebar). */
  showLabel?: boolean;
};

/**
 * The signed-in persona's menu in both shells: their initials open it, it names them and their
 * role, and **Sign out** signs out. The shell's guard then sends the browser to `/sign-in`.
 */
export function PersonaMenu({ showLabel = false }: PersonaMenuProps) {
  const t = useTranslations('personaMenu');
  const session = useDemoQuery(getSession, []);
  // Only rendered inside a guard that has a signed-in persona; nothing to show otherwise.
  const persona = session.status === 'success' ? session.data.persona : null;
  if (!persona) return null;

  const roleLabel = t('role', { role: persona.role });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {showLabel ? (
          <Button
            variant="ghost"
            className="h-auto w-full justify-start gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-accent/60"
          >
            {/* Named by sr-only text so the accessible name matches "Account menu for {name}"
                while still containing the visible name (WCAG 2.5.3). */}
            <span className="sr-only">{t('trigger', { name: persona.name })}</span>
            <Avatar size="sm" aria-hidden="true" className="shrink-0">
              <AvatarFallback>{initialsOf(persona.name)}</AvatarFallback>
            </Avatar>
            <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-sm font-medium text-foreground">{persona.name}</span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {roleLabel}
              </span>
            </span>
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="rounded-full">
            {/* Named by text, not aria-label: a visible label ("FA") must be part of the name
                (WCAG 2.5.3), and the initials alone say little, so they are hidden instead. */}
            <span className="sr-only">{t('trigger', { name: persona.name })}</span>
            <Avatar size="sm" aria-hidden="true">
              <AvatarFallback>{initialsOf(persona.name)}</AvatarFallback>
            </Avatar>
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={showLabel ? 'start' : 'end'}
        side={showLabel ? 'top' : 'bottom'}
        className="min-w-56"
      >
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-sm text-foreground">{persona.name}</span>
          <span className="text-xs font-normal text-muted-foreground">{persona.email}</span>
          <span className="text-xs font-normal text-muted-foreground">{roleLabel}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {persona.role === 'client' ? (
          <DropdownMenuItem asChild>
            <Link href="/app/settings">
              <Settings aria-hidden="true" />
              {t('settings')}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          onSelect={() => {
            signOut().catch(() => toast.error(t('signOutFailed')));
          }}
        >
          <LogOut aria-hidden="true" />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
