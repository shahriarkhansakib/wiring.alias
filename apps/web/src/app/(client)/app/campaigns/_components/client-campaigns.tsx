'use client';

import type { CampaignStatus, RunStage } from '@alias/contracts';
import { ArrowUpRight, Megaphone, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getBrief } from '@/lib/data/briefs';
import { listCampaignsWithMetrics } from '@/lib/data/campaigns';
import { listClientsFor } from '@/lib/data/organisations';
import { getCurrentRun, listRuns } from '@/lib/data/runs';
import { selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'live' | 'in_progress' | 'paused' | 'ended';

type CampaignRow = {
  key: string;
  organisationId: string;
  href: string;
  name: string;
  subtitle: string | null;
  runNumber: number | null;
  campaignStatus: CampaignStatus | null;
  runStage: RunStage | null;
  budget: number | null;
  spend: number | null;
  messages: number | null;
  dateIso: string | null;
  isPublished: boolean;
};

function rowFilterCategory(row: CampaignRow): Exclude<StatusFilter, 'all'> {
  if (row.campaignStatus === 'live') return 'live';
  if (row.campaignStatus === 'paused') return 'paused';
  if (row.campaignStatus === 'ended') return 'ended';
  return 'in_progress';
}

async function readCampaignRows(): Promise<CampaignRow[]> {
  const organisations = await listClientsFor();

  const perOrg = await Promise.all(
    organisations.map(async (org): Promise<CampaignRow[]> => {
      const [campaignsWithMetrics, runs, currentRun] = await Promise.all([
        listCampaignsWithMetrics(org.id),
        listRuns(org.id),
        getCurrentRun(org.id),
      ]);

      const runNumberById = new Map(runs.map((run) => [run.id, run.number]));
      const publishedRunIds = new Set(campaignsWithMetrics.map(({ campaign }) => campaign.runId));
      const rows: CampaignRow[] = [];

      // Published campaigns for this business
      for (const { campaign, metrics } of campaignsWithMetrics) {
        rows.push({
          key: campaign.id,
          organisationId: org.id,
          href: `/app/campaigns/${campaign.id}`,
          name: org.name,
          subtitle: campaign.name,
          runNumber: runNumberById.get(campaign.runId) ?? null,
          campaignStatus: campaign.status,
          runStage: null,
          budget: campaign.budget,
          spend: metrics?.spend ?? null,
          messages: metrics?.messages ?? null,
          dateIso: campaign.publishedAt,
          isPublished: true,
        });
      }

      // Active unpublished run, or a pre-run entry so every client business is clickable
      if (currentRun && !publishedRunIds.has(currentRun.id)) {
        const brief = await getBrief(currentRun.id);
        rows.unshift({
          key: `run-${currentRun.id}`,
          organisationId: org.id,
          href: `/app/campaigns?org=${org.id}&run=${currentRun.id}`,
          name: org.name,
          subtitle: brief?.offer ?? null,
          runNumber: currentRun.number,
          campaignStatus: null,
          runStage: currentRun.stage,
          budget: brief?.budget ?? null,
          spend: null,
          messages: null,
          dateIso: currentRun.startedAt,
          isPublished: false,
        });
      } else if (rows.length === 0) {
        rows.push({
          key: `org-${org.id}`,
          organisationId: org.id,
          href: `/app/campaigns?org=${org.id}`,
          name: org.name,
          subtitle: org.city,
          runNumber: null,
          campaignStatus: null,
          runStage: null,
          budget: null,
          spend: null,
          messages: null,
          dateIso: null,
          isPublished: false,
        });
      }

      return rows;
    }),
  );

  return perOrg.flat();
}

/**
 * The client's Campaigns Table (`/app/campaigns`): lists all of the client's businesses/campaigns
 * (e.g. Kanchan Bake House, Kanchan Catering). Clicking any row switches to that workspace and
 * opens its 6-stage Client Campaign Workspace.
 */
export function ClientCampaigns() {
  const t = useTranslations('clientCampaigns');
  const stageLabels = useTranslations('adminLabels');
  const format = useFormatter();
  const router = useRouter();
  const searchId = useId();
  const statusId = useId();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const query = useDemoQuery(readCampaignRows, []);

  if (query.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={query.retry} />;
  }
  if (query.status === 'loading') return <LoadingState />;

  if (query.data.length === 0) {
    return <EmptyState icon={Megaphone} title={t('emptyTitle')} description={t('empty')} />;
  }

  const normalizedQuery = search.trim().toLowerCase();
  const filteredRows = query.data.filter((row) => {
    if (statusFilter !== 'all' && rowFilterCategory(row) !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return (
      row.name.toLowerCase().includes(normalizedQuery) ||
      (row.subtitle?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  });

  async function openRow(row: CampaignRow) {
    await selectOrganisation({ organisationId: row.organisationId });
    router.push(row.href);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Top toolbar: search, status filter, count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-52 flex-1 sm:max-w-sm">
            <Label htmlFor={searchId} className="sr-only">
              {t('table.searchLabel')}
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
              placeholder={t('table.searchPlaceholder')}
              className="pl-9"
            />
          </div>

          <div className="w-44">
            <Label htmlFor={statusId} className="sr-only">
              {t('table.statusLabel')}
            </Label>
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <SelectTrigger
                id={statusId}
                aria-label={t('table.statusLabel')}
                className="w-full bg-card"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['all', 'live', 'in_progress', 'paused', 'ended'] as const).map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`table.statuses.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Badge variant="neutral" className="h-8 px-3 text-xs tabular-nums">
          {t('table.count', { count: query.data.length })}
        </Badge>
      </div>

      {filteredRows.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          {t('table.noMatches')}
        </div>
      ) : (
        <Table label={t('table.label')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('table.columns.campaign')}</TableHead>
              <TableHead>{t('table.columns.status')}</TableHead>
              <TableHead>{t('table.columns.budget')}</TableHead>
              <TableHead>{t('table.columns.results')}</TableHead>
              <TableHead>{t('table.columns.date')}</TableHead>
              <TableHead className="text-right">{t('table.columns.action')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.map((row) => {
              const formattedDate = row.dateIso
                ? format.dateTime(new Date(row.dateIso), { dateStyle: 'medium' })
                : null;

              return (
                <TableRow key={row.key}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={row.href}
                          onClick={(event) => {
                            event.preventDefault();
                            void openRow(row);
                          }}
                          className="font-medium text-foreground underline-offset-4 hover:underline"
                        >
                          {row.name}
                        </a>
                        {row.runNumber !== null ? (
                          <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground">
                            {t('table.runBadge', { number: row.runNumber })}
                          </span>
                        ) : null}
                      </div>
                      {row.subtitle ? (
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          {row.subtitle}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    {row.campaignStatus ? (
                      <CampaignStatusBadge status={row.campaignStatus} />
                    ) : row.runStage ? (
                      <Badge variant="neutral">{stageLabels(`runStage.${row.runStage}`)}</Badge>
                    ) : (
                      <Badge variant="neutral">{stageLabels('runStage.none')}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.budget !== null ? (
                      <Money amount={row.budget} />
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.spend !== null && row.messages !== null ? (
                      <span className="text-xs text-muted-foreground">
                        <Money amount={row.spend} className="text-foreground" /> ·{' '}
                        {t('table.messagesCount', { count: row.messages })}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {formattedDate ? (
                      row.isPublished ? (
                        t('published', { date: formattedDate })
                      ) : (
                        t('table.started', { date: formattedDate })
                      )
                    ) : (
                      <span>—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <a
                      href={row.href}
                      aria-label={t('table.openCampaign', { name: row.name })}
                      onClick={(event) => {
                        event.preventDefault();
                        void openRow(row);
                      }}
                      className={cn(
                        buttonVariants({ variant: 'ghost', size: 'icon' }),
                        'size-8 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </a>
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
