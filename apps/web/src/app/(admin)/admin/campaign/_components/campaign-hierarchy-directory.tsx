'use client';

import type { Brief, Campaign, ClientOrganisation, MetaConnection, Run } from '@alias/contracts';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Folder,
  Layers,
  MapPin,
  Megaphone,
  Search,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { assignedStaffNames } from '@/app/(admin)/admin/_components/staff-names';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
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
import { getBrief } from '@/lib/data/briefs';
import { getCampaignForRun } from '@/lib/data/campaigns';
import { getMetaConnection } from '@/lib/data/meta';
import { listClientsFor, listStaff } from '@/lib/data/organisations';
import { listRuns } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'live' | 'in_progress' | 'ended' | 'no_run';

type RunItem = {
  run: Run;
  brief: Brief | null;
  campaign: Campaign | null;
};

type ClientGroup = {
  organisation: ClientOrganisation;
  staffNames: string[];
  meta: MetaConnection;
  runs: RunItem[];
};

function runStatusCategory(item: RunItem): Exclude<StatusFilter, 'all' | 'no_run'> {
  if (item.campaign?.status === 'live') return 'live';
  if (item.campaign?.status === 'ended') return 'ended';
  return 'in_progress';
}

async function readCampaignDirectory(): Promise<ClientGroup[]> {
  const [clients, staff] = await Promise.all([listClientsFor(), listStaff()]);
  return Promise.all(
    clients.map(async (organisation) => {
      const [runs, meta] = await Promise.all([
        listRuns(organisation.id),
        getMetaConnection(organisation.id),
      ]);
      const runItems = await Promise.all(
        runs
          .slice()
          .reverse()
          .map(async (run) => {
            const [brief, campaign] = await Promise.all([
              getBrief(run.id),
              getCampaignForRun(run.id),
            ]);
            return { run, brief, campaign };
          }),
      );
      return {
        organisation,
        staffNames: assignedStaffNames(organisation.assignedStaffIds, staff),
        meta,
        runs: runItems,
      };
    }),
  );
}

/**
 * Hierarchical Campaign Directory (`/admin/campaign`): grouped client cards with expandable and
 * collapsible parent rows and tree-connected child campaign/run rows. Clicking any campaign or run
 * name opens the unified Campaign Workspace (`/admin/campaign?client={id}`).
 */
export function CampaignHierarchyDirectory() {
  const t = useTranslations('adminCampaignWorkspace');
  const labels = useTranslations('adminLabels');
  const campaignStatusT = useTranslations('campaignStatus');
  const format = useFormatter();
  const searchId = useId();
  const statusId = useId();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const query = useDemoQuery(readCampaignDirectory, []);

  if (query.status === 'loading') return <LoadingState />;
  if (query.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={query.retry} />;
  }
  if (query.data.length === 0) {
    return (
      <EmptyState icon={Megaphone} title={t('emptyTitle')} description={t('emptyDescription')} />
    );
  }

  const normalizedQuery = search.trim().toLowerCase();

  const filteredGroups = query.data
    .map((group) => {
      const orgMatches =
        !normalizedQuery ||
        group.organisation.name.toLowerCase().includes(normalizedQuery) ||
        group.organisation.city.toLowerCase().includes(normalizedQuery) ||
        group.organisation.industry.toLowerCase().includes(normalizedQuery) ||
        group.staffNames.some((name) => name.toLowerCase().includes(normalizedQuery));

      const matchingRuns = group.runs.filter((item) => {
        if (statusFilter !== 'all') {
          if (statusFilter === 'no_run') return false;
          if (runStatusCategory(item) !== statusFilter) return false;
        }
        if (!normalizedQuery || orgMatches) return true;
        const campaignName = item.campaign?.name.toLowerCase() ?? '';
        const offer = item.brief?.offer.toLowerCase() ?? '';
        const stage = labels(`runStage.${item.run.stage}`).toLowerCase();
        return (
          campaignName.includes(normalizedQuery) ||
          offer.includes(normalizedQuery) ||
          stage.includes(normalizedQuery) ||
          `run ${item.run.number}`.includes(normalizedQuery)
        );
      });

      if (statusFilter === 'no_run') {
        if (group.runs.length > 0 || !orgMatches) return null;
        return { ...group, visibleRuns: [] as RunItem[] };
      }

      if (statusFilter === 'all') {
        if (group.runs.length === 0) {
          return orgMatches ? { ...group, visibleRuns: [] as RunItem[] } : null;
        }
        return matchingRuns.length > 0 ? { ...group, visibleRuns: matchingRuns } : null;
      }

      return matchingRuns.length > 0 ? { ...group, visibleRuns: matchingRuns } : null;
    })
    .filter((group): group is ClientGroup & { visibleRuns: RunItem[] } => group !== null);

  const totalClients = query.data.length;
  const totalRuns = query.data.reduce((sum, group) => sum + group.runs.length, 0);

  function toggleGroup(id: string) {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Top toolbar: search, status filter, summary badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-56 flex-1 sm:max-w-sm">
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

          <div className="w-44">
            <Label htmlFor={statusId} className="sr-only">
              {t('directory.statusLabel')}
            </Label>
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <SelectTrigger
                id={statusId}
                aria-label={t('directory.statusLabel')}
                className="w-full bg-card"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['all', 'live', 'in_progress', 'ended', 'no_run'] as const).map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`directory.statuses.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Badge variant="neutral" className="h-8 px-3 text-xs tabular-nums">
          {t('directory.summary', { clients: totalClients, runs: totalRuns })}
        </Badge>
      </div>

      {/* Grouped expandable client cards */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          {t('directory.noMatches')}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredGroups.map((group) => {
            const expanded = !collapsedIds[group.organisation.id];
            const staffLabel =
              group.staffNames.length > 0 ? group.staffNames.join(', ') : labels('unassigned');
            const liveCount = group.runs.filter((item) => item.campaign?.status === 'live').length;

            return (
              <section
                key={group.organisation.id}
                aria-label={group.organisation.name}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                {/* Full-width clickable parent folder row */}
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleGroup(group.organisation.id)}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 bg-muted/25 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground"
                    >
                      {expanded ? (
                        <ChevronDown className="size-4" />
                      ) : (
                        <ChevronRight className="size-4" />
                      )}
                    </span>

                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/15 text-primary"
                    >
                      <Folder className="size-4" />
                    </span>

                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {group.organisation.name}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background/70 px-1.5 py-0.5 text-xs text-muted-foreground">
                          <MapPin aria-hidden="true" className="size-3" />
                          {group.organisation.city}
                        </span>
                      </div>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Users aria-hidden="true" className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {t('directory.staffLabel', { names: staffLabel })}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Parent pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral" className="gap-1 tabular-nums">
                      <Layers aria-hidden="true" className="size-3" />
                      {t('directory.runCount', { count: group.runs.length })}
                    </Badge>
                    {liveCount > 0 ? (
                      <Badge variant="success" className="tabular-nums">
                        {t('directory.campaignCount', { count: liveCount })}
                      </Badge>
                    ) : null}
                    <Badge variant={group.meta.status === 'connected' ? 'success' : 'neutral'}>
                      {labels(`metaStatus.${group.meta.status}`)}
                    </Badge>
                  </div>
                </button>

                {/* Indented child rows with tree connector lines */}
                {expanded ? (
                  <div className="border-t border-border/80 bg-background/40 px-4 py-2">
                    {group.visibleRuns.length > 0 ? (
                      <ul className="relative ml-3.5 border-l border-border/80 pl-5">
                        {group.visibleRuns.map((item) => {
                          const displayName =
                            item.campaign?.name ??
                            (item.brief
                              ? `${t('runBadge', { number: item.run.number })} · ${item.brief.offer}`
                              : `${t('runBadge', { number: item.run.number })} · ${labels(`runStage.${item.run.stage}`)}`);
                          const statusBadgeVariant =
                            item.campaign?.status === 'live' ? 'success' : 'neutral';
                          const statusText = item.campaign
                            ? campaignStatusT(item.campaign.status)
                            : labels(`runStage.${item.run.stage}`);
                          const dateText = item.campaign
                            ? t('directory.publishedDate', {
                                date: format.dateTime(new Date(item.campaign.publishedAt), {
                                  dateStyle: 'medium',
                                }),
                              })
                            : t('directory.startedDate', {
                                date: format.dateTime(new Date(item.run.startedAt), {
                                  dateStyle: 'medium',
                                }),
                              });

                          return (
                            <li
                              key={item.run.id}
                              className="relative flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/35"
                            >
                              {/* Horizontal tree branch connector */}
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute top-1/2 -left-5 h-px w-4 bg-border/80"
                              />

                              <div className="flex min-w-0 flex-1 items-center gap-3">
                                <span
                                  aria-hidden="true"
                                  className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground"
                                >
                                  <Megaphone className="size-3.5" />
                                </span>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                      href={`/admin/campaign?client=${group.organisation.id}`}
                                      className="truncate text-sm font-medium text-foreground underline-offset-4 hover:underline"
                                    >
                                      {displayName}
                                    </Link>
                                    <span className="shrink-0 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground">
                                      {t('runBadge', { number: item.run.number })}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                    {item.brief ? (
                                      <span className="tabular-nums">
                                        <Money amount={item.brief.budget} /> ·{' '}
                                        {t('directory.budgetDuration', {
                                          days: item.brief.durationDays,
                                        })}
                                      </span>
                                    ) : (
                                      <span>{labels(`runStage.${item.run.stage}`)}</span>
                                    )}
                                    <span className="tabular-nums">{dateText}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2.5">
                                <Badge variant={statusBadgeVariant}>{statusText}</Badge>
                                <Link
                                  href={`/admin/campaign?client=${group.organisation.id}`}
                                  aria-label={t('directory.openWorkspace', { name: displayName })}
                                  className={cn(
                                    buttonVariants({ variant: 'ghost', size: 'icon' }),
                                    'size-8 text-muted-foreground hover:text-foreground',
                                  )}
                                >
                                  <ArrowUpRight aria-hidden="true" className="size-4" />
                                </Link>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <div className="relative ml-3.5 border-l border-border/80 pl-5">
                        <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/35">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 -left-5 h-px w-4 bg-border/80"
                          />
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <Link
                              href={`/admin/campaign?client=${group.organisation.id}`}
                              className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
                            >
                              {t('directory.noRunRow')}
                            </Link>
                            <span className="text-xs text-muted-foreground">
                              {t('directory.noRunHint')}
                            </span>
                          </div>
                          <Link
                            href={`/admin/campaign?client=${group.organisation.id}`}
                            className={buttonVariants({ variant: 'outline', size: 'sm' })}
                          >
                            {t('directory.openWorkspaceAction')}
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
