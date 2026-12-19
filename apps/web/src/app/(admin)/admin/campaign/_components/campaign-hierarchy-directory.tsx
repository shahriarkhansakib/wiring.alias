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
  type AdminCampaignListItem,
  filterAdminCampaigns,
  listAdminCampaigns,
} from '@/lib/admin-campaigns-api';
import { cn } from '@/lib/utils';

type StageFilter = 'all' | CampaignStep;

/**
 * Admin Campaign Directory (`/admin/campaign`):
 * - Lists campaigns across every client organisation from the API, newest first.
 * - Filters by client organisation, stage (`Brief`, `Budget`, `Creatives`, `Live`), and search.
 * - Clicking a campaign opens the four-step workspace (`/admin/campaign?organisation=...&campaign=...`).
 */
export function CampaignHierarchyDirectory() {
  const t = useTranslations('adminCampaignWorkspace');
  const format = useFormatter();
  const searchId = useId();
  const clientFilterId = useId();
  const stageFilterId = useId();

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [items, setItems] = useState<AdminCampaignListItem[]>([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');

  const requestCounterRef = useRef(0);

  const loadCampaigns = useCallback(async () => {
    const requestId = ++requestCounterRef.current;
    setStatus('loading');
    try {
      const result = await listAdminCampaigns();
      if (requestId !== requestCounterRef.current) return;
      setOrganisations(result.organisations);
      setItems(result.items);
      setStatus('ready');
    } catch {
      if (requestId !== requestCounterRef.current) return;
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadCampaigns();
    return () => {
      requestCounterRef.current += 1;
    };
  }, [loadCampaigns]);

  if (status === 'loading') return <LoadingState />;
  if (status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadCampaigns()} />;
  }
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t('emptyCampaignsTitle')}
        description={t('emptyCampaignsDescription')}
      />
    );
  }

  const filteredItems = filterAdminCampaigns(items, {
    organisationId: clientFilter,
    step: stageFilter,
    search,
  });

  function clearFilters() {
    setSearch('');
    setClientFilter('all');
    setStageFilter('all');
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Label htmlFor={searchId} className="sr-only">
              {t('directory.searchLabel')}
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
              placeholder={t('directory.searchPlaceholder')}
              className="pl-9"
            />
          </div>

          <div className="w-52">
            <Label htmlFor={clientFilterId} className="sr-only">
              {t('directory.clientLabel')}
            </Label>
            <Select value={clientFilter} onValueChange={setClientFilter}>
              <SelectTrigger
                id={clientFilterId}
                aria-label={t('directory.clientLabel')}
                className="w-full bg-card"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('directory.allClients')}</SelectItem>
                {organisations.map((org) => (
                  <SelectItem key={org.id} value={org.id}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Label htmlFor={stageFilterId} className="sr-only">
              {t('directory.stageLabel')}
            </Label>
            <Select
              value={stageFilter}
              onValueChange={(value) => setStageFilter(value as StageFilter)}
            >
              <SelectTrigger
                id={stageFilterId}
                aria-label={t('directory.stageLabel')}
                className="w-full bg-card"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('directory.allStages')}</SelectItem>
                {CAMPAIGN_STEPS.map((step) => (
                  <SelectItem key={step} value={step}>
                    {t(`steps.${step}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Badge variant="neutral" className="h-8 px-3 text-xs tabular-nums">
          {t('directory.summary', {
            clients: organisations.length,
            campaigns: items.length,
          })}
        </Badge>
      </div>

      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">{t('directory.noMatches')}</p>
          <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
            {t('directory.clearFilters')}
          </Button>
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
            {filteredItems.map(({ organisation, campaign }) => {
              const href = `/admin/campaign?organisation=${organisation.id}&campaign=${campaign.id}`;
              return (
                <TableRow key={campaign.id}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={href}
                        className="font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        {campaign.name}
                      </Link>
                      <Badge variant="neutral" className="tabular-nums">
                        {t('runBadge', { number: campaign.number })}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>{organisation.name}</TableCell>
                  <TableCell>
                    <Badge variant={campaign.step === 'live' ? 'success' : 'neutral'}>
                      {t(`steps.${campaign.step}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {format.dateTime(new Date(campaign.startedAt), { dateStyle: 'medium' })}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={href}
                      aria-label={t('directory.openWorkspace', { name: campaign.name })}
                      className={cn(
                        buttonVariants({ variant: 'ghost', size: 'sm' }),
                        'inline-flex items-center gap-1',
                      )}
                    >
                      <span>{t('directory.open')}</span>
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
