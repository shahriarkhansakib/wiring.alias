'use client';

import { ChevronsUpDown, LogOut, Palette, Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useSession } from '@/components/session-provider';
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
import { initialsOf } from '@/lib/initials';
import { roleFromAccess, SIGN_IN_PATH } from '@/lib/persona-home';

type PersonaMenuProps = {
  /** Renders the persona's name and role alongside the avatar (used in the expanded sidebar). */
  showLabel?: boolean;
};

/**
 * The signed-in persona's menu in both shells: their initials open it, it names them and their
 * role, and **Sign out** signs out. Clients also find their settings here, staff the internal
 * style guide. The shell's guard then sends the browser to `/sign-in`.
 */
export function PersonaMenu({ showLabel = false }: PersonaMenuProps) {
  const t = useTranslations('personaMenu');
  const router = useRouter();
  const session = useSession();
  // Only rendered inside a guard that has an authenticated session; nothing to show otherwise.
  if (session.status !== 'authenticated') return null;

  const { user } = session.access;
  const role = roleFromAccess(session.access);
  const roleLabel = t('role', { role });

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
            <span className="sr-only">{t('trigger', { name: user.name })}</span>
            <Avatar size="sm" aria-hidden="true" className="shrink-0">
              <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
            </Avatar>
            <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-sm font-medium text-foreground">{user.name}</span>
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
            <span className="sr-only">{t('trigger', { name: user.name })}</span>
            <Avatar size="sm" aria-hidden="true">
              <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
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
          <span className="text-sm text-foreground">{user.name}</span>
          <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
          <span className="text-xs font-normal text-muted-foreground">{roleLabel}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {role === 'client' ? (
          <DropdownMenuItem asChild>
            <Link href="/app/settings">
              <Settings aria-hidden="true" />
              {t('settings')}
            </Link>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem asChild>
            <Link href="/design">
              <Palette aria-hidden="true" />
              {t('designSystem')}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => {
            session
              .signOut()
              .then(() => router.push(SIGN_IN_PATH))
              .catch(() => toast.error(t('signOutFailed')));
          }}
        >
          <LogOut aria-hidden="true" />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
