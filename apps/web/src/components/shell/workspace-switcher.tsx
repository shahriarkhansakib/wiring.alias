'use client';

import { ChevronsUpDown } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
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
import { listWorkspaceSummaries, type ProgressStep } from '@/lib/data/progress';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

const STEP_KEY = {
  chat: 'chat',
  brief: 'brief',
  plan: 'plan',
  creatives: 'creatives',
  connect_meta: 'connectMeta',
  live: 'live',
  results: 'results',
} as const satisfies Record<ProgressStep, string>;

/**
 * The client's workspace switcher (D2): a menu of the organisations the signed-in client belongs
 * to, the selected one checked, with each workspace's current stage. Picking another changes the
 * selected organisation in the store, and redirects to `/app` when leaving an org-scoped detail
 * route such as `/app/campaigns/[id]`.
 */
export function WorkspaceSwitcher() {
  const t = useTranslations('workspaceSwitcher');
  const pathname = usePathname();
  const router = useRouter();
  const workspaces = useDemoQuery(listWorkspaceSummaries, []);
  const session = useDemoQuery(getSession, []);

  if (workspaces.status === 'error') {
    return (
      <Button variant="ghost" size="sm" onClick={workspaces.retry}>
        {t('loadError')}
      </Button>
    );
  }
  if (workspaces.status === 'loading' || session.status !== 'success') {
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
    workspaces.data.find((entry) => entry.organisation.id === selectedId) ?? workspaces.data[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="min-w-0">
          {/* The visible name alone says little to a screen reader, so it says "Workspace: …". */}
          <span className="sr-only">
            {t('current', { name: selected?.organisation.name ?? t('label') })}
          </span>
          <span aria-hidden="true" className="truncate font-medium">
            {selected?.organisation.name ?? t('label')}
          </span>
          <ChevronsUpDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-60">
        <DropdownMenuLabel>{t('label')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={selectedId ?? undefined}
          onValueChange={(organisationId) => {
            const target = workspaces.data.find(
              (entry) => entry.organisation.id === organisationId,
            );
            selectOrganisation({ organisationId })
              .then(() => {
                if (target) toast.success(t('switched', { name: target.organisation.name }));
                if (pathname.startsWith('/app/campaigns/')) {
                  router.push('/app');
                }
              })
              .catch(() => toast.error(t('switchFailed')));
          }}
        >
          {workspaces.data.map(({ organisation, hasRun, step }) => (
            <DropdownMenuRadioItem
              key={organisation.id}
              value={organisation.id}
              className="flex items-center justify-between gap-4"
            >
              <span className="truncate">{organisation.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {hasRun ? t(`stages.${STEP_KEY[step]}`) : t('stages.notStarted')}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
