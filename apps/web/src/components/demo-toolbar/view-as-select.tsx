'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getSession, listDemoPersonas, signIn, signOut } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { homeFor } from '@/lib/persona-home';
import { endSessionNavigation, startSessionNavigation } from '@/lib/session-navigation';

/** The `Select` value for "Signed out" (persona ids never look like this). */
const SIGNED_OUT = 'signed-out';

/**
 * **View as**: signs in as a demo persona (or out) and goes to their home, `/app` or `/admin`
 * (`/` when signed out). The move is announced first, so the page being left doesn't redirect the
 * new persona to `/sign-in` on the way (see `src/lib/session-navigation.ts`).
 */
export function ViewAsSelect() {
  const t = useTranslations('demoToolbar');
  const router = useRouter();
  const pathname = usePathname();
  const triggerId = useId();
  const personas = useDemoQuery(listDemoPersonas, []);
  const session = useDemoQuery(getSession, []);

  const isReady = personas.status === 'success' && session.status === 'success';
  // Always a string: '' shows the placeholder while loading. An `undefined` value would make
  // Radix switch the Select from uncontrolled to controlled, which it warns about.
  const value = isReady ? (session.data.persona?.id ?? SIGNED_OUT) : '';

  async function viewAs(personaId: string) {
    const persona =
      personas.status === 'success'
        ? (personas.data.find((candidate) => candidate.id === personaId) ?? null)
        : null;
    const home = homeFor(persona?.role ?? null);
    startSessionNavigation(home, pathname);
    try {
      await (persona ? signIn({ email: persona.email }) : signOut());
      router.push(home);
    } catch {
      endSessionNavigation();
      toast.error(t('viewAsFailed'));
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={triggerId} className="text-xs font-normal">
        {t('viewAs')}
      </Label>
      <Select value={value} onValueChange={viewAs} disabled={!isReady}>
        <SelectTrigger id={triggerId} className="bg-background">
          <SelectValue placeholder={t('loading')} />
        </SelectTrigger>
        <SelectContent>
          {personas.status === 'success' &&
            personas.data.map((persona) => (
              <SelectItem key={persona.id} value={persona.id}>
                {t('role', { role: persona.role })}
              </SelectItem>
            ))}
          <SelectItem value={SIGNED_OUT}>{t('signedOut')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
