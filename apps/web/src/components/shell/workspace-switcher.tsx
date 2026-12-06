'use client';

import { ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { listClientsFor } from '@/lib/data/organisations';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/**
 * The client's workspace switcher (D2): a menu of the organisations the signed-in client belongs
 * to, the selected one checked. Picking another changes the selected organisation in the store,
 * and every screen reading it updates.
 */
export function WorkspaceSwitcher() {
  const t = useTranslations('workspaceSwitcher');
  const organisations = useDemoQuery(() => listClientsFor(), []);
  const session = useDemoQuery(getSession, []);

  if (organisations.status === 'error') {
    return (
      <Button variant="ghost" size="sm" onClick={organisations.retry}>
        {t('loadError')}
      </Button>
    );
  }
  if (organisations.status === 'loading' || session.status !== 'success') {
    return (
      <div role="status" className="flex items-center">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-4 w-32" />
      </div>
    );
  }

  const selectedId = session.data.selectedOrganisationId;
  // Falls back to the first organisation, so the trigger always has a visible name.
  const selected =
    organisations.data.find((organisation) => organisation.id === selectedId) ??
    organisations.data[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="min-w-0">
          {/* The visible name alone says little to a screen reader, so it says "Workspace: …". */}
          <span className="sr-only">{t('current', { name: selected?.name ?? t('label') })}</span>
          <span aria-hidden="true" className="truncate font-medium">
            {selected?.name ?? t('label')}
          </span>
          <ChevronsUpDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>{t('label')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={selectedId ?? undefined}
          onValueChange={(organisationId) => {
            selectOrganisation({ organisationId }).catch(() => toast.error(t('switchFailed')));
          }}
        >
          {organisations.data.map((organisation) => (
            <DropdownMenuRadioItem key={organisation.id} value={organisation.id}>
              {organisation.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
