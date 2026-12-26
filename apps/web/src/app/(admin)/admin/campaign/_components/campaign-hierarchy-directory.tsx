'use client';

import { CAMPAIGN_STEPS, type CampaignStep, type Organisation } from '@alias/contracts';
import { ArrowUpRight, Megaphone, Search } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type AdminCampaignItem,
  adminCampaignHref,
  filterAdminCampaigns,
  listAdminCampaigns,
} from '@/lib/admin-campaigns-api';
import { cn } from '@/lib/utils';

type StepFilter = 'all' | CampaignStep;

type DirectoryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; organisations: Organisation[]; items: AdminCampaignItem[] };

function stepBadgeVariant(step: CampaignStep): 'success' | 'primary' | 'neutral' {
  if (step === 'live') return 'success';
  if (step === 'brief') return 'neutral';
  return 'primary';
}

/**
 * Admin Campaign directory (`/admin/campaign`) wired to the real REST API:
 * - Lists every campaign across every organisation visible to the signed-in admin/staff user.
 * - Supports client, stage, and search filters with a clear-filters recovery state.
 * - Links each campaign into the 4-step API workspace (`/admin/campaign?organisation=...&campaign=...`).
 */
export function CampaignHierarchyDirectory({
  initialOrganisationId = null,
}: {
  /** Opens the list filtered to this client. An unknown id shows every client. */
  initialOrganisationId?: string | null;
}) {
  const t = useTranslations('adminCampaignWorkspace');
  const format = useFormatter();

  const searchId = useId();
  const clientFilterId = useId();
  const stepFilterId = useId();

  const [state, setState] = useState<DirectoryState>({ status: 'loading' });
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<'all' | string>(initialOrganisationId ?? 'all');
  const [stepFilter, setStepFilter] = useState<StepFilter>('all');

  const reqRef = useRef(0);

  const loadDirectory = useCallback(async () => {
    const reqId = ++reqRef.current;
    setState({ status: 'loading' });
    try {
      const data = await listAdminCampaigns();
      if (reqId !== reqRef.current) return;
      setState({
        status: 'ready',
        organisations: data.organisations,
        items: data.items,
      });
    } catch {
      if (reqId !== reqRef.current) return;
      setState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
    return () => {
      reqRef.current += 1;
    };
  }, [loadDirectory]);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('directory.loadError')} onRetry={() => void loadDirectory()} />;
  }

  if (state.items.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t('directory.emptyTitle')}
        description={t('directory.emptyDescription')}
      />
    );
  }

  const activeClient = state.organisations.some((org) => org.id === clientFilter)
    ? clientFilter
    : 'all';
  const filtered = filterAdminCampaigns(state.items, {
    organisationId: activeClient,
    step: stepFilter,
    search,
  });
  const hasFilters = search.trim().length > 0 || activeClient !== 'all' || stepFilter !== 'all';

  function handleClearFilters() {
    setSearch('');
    setClientFilter('all');
    setStepFilter('all');
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Label htmlFor={searchId} className="sr-only">
              {t('directory.searchApiLabel')}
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
              placeholder={t('directory.searchApiPlaceholder')}
              className="pl-9"
            />
          </div>

          <div className="w-48 shrink-0">
            <Label htmlFor={clientFilterId} className="sr-only">
              {t('directory.clientLabel')}
            </Label>
            <Select
              value={activeClient}
              onValueChange={(value) => {
                if (value) setClientFilter(value);
              }}
            >
              <SelectTrigger id={clientFilterId} aria-label={t('directory.clientLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('directory.allClients')}</SelectItem>
                {state.organisations.map((org) => (
                  <SelectItem key={org.id} value={org.id}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-40 shrink-0">
            <Label htmlFor={stepFilterId} className="sr-only">
              {t('directory.stepLabel')}
            </Label>
            <Select
              value={stepFilter}
              onValueChange={(value) => {
                if (value) setStepFilter(value as StepFilter);
              }}
            >
              <SelectTrigger id={stepFilterId} aria-label={t('directory.stepLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('directory.steps.all')}</SelectItem>
                {CAMPAIGN_STEPS.map((step) => (
                  <SelectItem key={step} value={step}>
                    {t(`directory.steps.${step}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Badge variant="neutral" className="tabular-nums">
          {t('directory.count', { count: filtered.length })}
        </Badge>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card/40 px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">{t('directory.noMatchesApi')}</p>
          {hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
              {t('directory.clearFilters')}
            </Button>
          ) : null}
        </div>
      ) : (
        <Table label={t('directory.tableLabel')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('directory.columns.campaign')}</TableHead>
              <TableHead>{t('directory.columns.client')}</TableHead>
              <TableHead>{t('directory.columns.stage')}</TableHead>
              <TableHead>{t('directory.columns.started')}</TableHead>
              <TableHead className="text-right">{t('directory.columns.action')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(({ organisation, campaign }) => {
              const href = adminCampaignHref({
                organisationId: organisation.id,
                campaignId: campaign.id,
              });
              return (
                <TableRow key={campaign.id}>
                  <TableCell className="max-w-md">
                    <div className="flex min-w-0 items-center gap-2">
                      <Link
                        href={href}
                        className="truncate font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        {campaign.name}
                      </Link>
                      <Badge variant="neutral" className="shrink-0">
                        {t('runBadge', { number: campaign.number })}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">
                    {organisation.name}
                  </TableCell>
                  <TableCell>
                    <Badge variant={stepBadgeVariant(campaign.step)}>
                      {t(`directory.steps.${campaign.step}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {format.dateTime(new Date(campaign.startedAt), { dateStyle: 'medium' })}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={href}
                      aria-label={t('directory.openWorkspace', { name: campaign.name })}
                      className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-8')}
                    >
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
