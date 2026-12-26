'use client';

import type { Organisation } from '@alias/contracts';
import { Building2, Megaphone, Search } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { initialsOf } from '@/lib/initials';
import { fetchOrganisations } from '@/lib/organisations-api';
import { cn } from '@/lib/utils';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; organisations: Organisation[] };

/**
 * Admin Clients list (`/admin/clients`): reads all real client organisations from
 * `GET /api/v1/organisations` with loading, empty, search, and error/retry states.
 */
export function ClientList() {
  const t = useTranslations('adminClients');
  const format = useFormatter();
  const searchId = useId();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` triggers manual retries.
  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    fetchOrganisations()
      .then((organisations) => {
        if (cancelled) return;
        setState({ status: 'ready', organisations });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const filtered = useMemo(() => {
    if (state.status !== 'ready') return [];
    const query = search.trim().toLowerCase();
    if (!query) return state.organisations;
    return state.organisations.filter((org) => org.name.toLowerCase().includes(query));
  }, [state, search]);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={retry} />;
  }
  if (state.organisations.length === 0) {
    return (
      <EmptyState icon={Building2} title={t('emptyTitle')} description={t('emptyDescription')} />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Label htmlFor={searchId} className="sr-only">
            {t('searchLabel')}
          </Label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
          />
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">
          {t('count', { count: filtered.length })}
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t('noMatchesTitle')}
          description={t('noMatchesDescription')}
        />
      ) : (
        <Table label={t('tableLabel')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('columns.name')}</TableHead>
              <TableHead>{t('columns.created')}</TableHead>
              <TableHead className="text-right">{t('columns.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((organisation) => (
              <TableRow key={organisation.id}>
                <TableCell className="max-w-md">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar size="sm" aria-hidden="true" className="shrink-0">
                      <AvatarFallback>{initialsOf(organisation.name)}</AvatarFallback>
                    </Avatar>
                    <Link
                      href={`/admin/clients/${organisation.id}`}
                      className="min-w-0 truncate rounded-sm font-medium underline-offset-4 hover:underline"
                    >
                      {organisation.name}
                    </Link>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                  {format.dateTime(new Date(organisation.createdAt), { dateStyle: 'medium' })}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href={`/admin/campaign?organisation=${organisation.id}`}
                          aria-label={t('openCampaign', { name: organisation.name })}
                          className={cn(
                            buttonVariants({ variant: 'ghost', size: 'icon' }),
                            'size-8 text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <Megaphone aria-hidden="true" className="size-4" />
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent>{t('campaign')}</TooltipContent>
                    </Tooltip>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
