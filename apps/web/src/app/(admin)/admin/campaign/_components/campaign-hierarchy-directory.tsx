'use client';

import type { CampaignStatus, MetaConnection, RunStage } from '@alias/contracts';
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
import { listClientOwners, listClientsFor, listStaff } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'live' | 'in_progress' | 'ended' | 'no_run';

type OrganisationCampaignItem = {
  id: string;
  name: string;
  city: string;
  staffNames: string[];
  metaStatus: MetaConnection['status'];
  runNumber: number | null;
  runStage: RunStage | null;
  startedAt: string | null;
  budget: number | null;
  durationDays: number | null;
  offer: string | null;
  campaignName: string | null;
  campaignStatus: CampaignStatus | null;
  publishedAt: string | null;
  previewOnly?: boolean;
};

type ClientOwnerGroup = {
  owner: {
    id: string;
    name: string;
    email: string;
  };
  staffNames: string[];
  items: OrganisationCampaignItem[];
};

/**
 * Two extra invented Bangladeshi SMB client folders shown on `/admin/campaign` only so the
 * multi-folder hierarchy can be previewed without altering shared demo store counts or tests.
 */
const PREVIEW_OWNER_GROUPS: ClientOwnerGroup[] = [
  {
    owner: {
      id: 'preview-owner-tariqul',
      name: 'Tariqul Alam',
      email: 'tariqul@dhakacraft.example',
    },
    staffNames: ['Tanvir Hasan'],
    items: [
      {
        previewOnly: true,
        id: 'preview-org-dhaka-craft',
        name: 'Dhaka Craft Leather',
        city: 'Banani, Dhaka',
        staffNames: ['Tanvir Hasan'],
        metaStatus: 'connected',
        runNumber: 2,
        runStage: 'live',
        startedAt: '2026-10-20T09:00:00Z',
        budget: 45000,
        durationDays: 21,
        offer: 'Handcrafted leather wallets and office bags',
        campaignName: 'Winter Leather Collection',
        campaignStatus: 'live',
        publishedAt: '2026-10-24T12:00:00Z',
      },
      {
        previewOnly: true,
        id: 'preview-org-gulshan-gifts',
        name: 'Gulshan Gift Studio',
        city: 'Gulshan-2, Dhaka',
        staffNames: ['Tanvir Hasan'],
        metaStatus: 'connected',
        runNumber: 1,
        runStage: 'creatives',
        startedAt: '2026-11-02T11:00:00Z',
        budget: 35000,
        durationDays: 14,
        offer: 'Curated corporate gift hampers',
        campaignName: null,
        campaignStatus: null,
        publishedAt: null,
      },
    ],
  },
  {
    owner: {
      id: 'preview-owner-nadia',
      name: 'Nadia Rahman',
      email: 'nadia@chattogramroast.example',
    },
    staffNames: ['Nusrat Jahan'],
    items: [
      {
        previewOnly: true,
        id: 'preview-org-ctg-roast',
        name: 'Chattogram Roast Coffee',
        city: 'Nasirabad, Chattogram',
        staffNames: ['Nusrat Jahan'],
        metaStatus: 'connected',
        runNumber: 1,
        runStage: 'plan',
        startedAt: '2026-11-05T10:00:00Z',
        budget: 25000,
        durationDays: 14,
        offer: 'Freshly roasted Arabica beans & cold brew packs',
        campaignName: null,
        campaignStatus: null,
        publishedAt: null,
      },
      {
        previewOnly: true,
        id: 'preview-org-agrabad-bar',
        name: 'Agrabad Espresso Bar',
        city: 'Agrabad, Chattogram',
        staffNames: ['Nusrat Jahan'],
        metaStatus: 'not_connected',
        runNumber: null,
        runStage: null,
        startedAt: null,
        budget: null,
        durationDays: null,
        offer: null,
        campaignName: null,
        campaignStatus: null,
        publishedAt: null,
      },
    ],
  },
];

function itemStatusCategory(item: OrganisationCampaignItem): Exclude<StatusFilter, 'all'> {
  if (item.runStage === null) return 'no_run';
  if (item.campaignStatus === 'live') return 'live';
  if (item.campaignStatus === 'ended') return 'ended';
  return 'in_progress';
}

async function readCampaignDirectory(): Promise<ClientOwnerGroup[]> {
  const [owners, organisations, staff] = await Promise.all([
    listClientOwners(),
    listClientsFor(),
    listStaff(),
  ]);

  const orgDetails = await Promise.all(
    organisations.map(async (organisation): Promise<OrganisationCampaignItem> => {
      const [run, meta] = await Promise.all([
        getCurrentRun(organisation.id),
        getMetaConnection(organisation.id),
      ]);
      const [brief, campaign] = run
        ? await Promise.all([getBrief(run.id), getCampaignForRun(run.id)])
        : [null, null];
      return {
        id: organisation.id,
        name: organisation.name,
        city: organisation.city,
        staffNames: assignedStaffNames(organisation.assignedStaffIds, staff),
        metaStatus: meta.status,
        runNumber: run?.number ?? null,
        runStage: run?.stage ?? null,
        startedAt: run?.startedAt ?? null,
        budget: brief?.budget ?? null,
        durationDays: brief?.durationDays ?? null,
        offer: brief?.offer ?? null,
        campaignName: campaign?.name ?? null,
        campaignStatus: campaign?.status ?? null,
        publishedAt: campaign?.publishedAt ?? null,
      };
    }),
  );

  const byOrgId = new Map(orgDetails.map((item) => [item.id, item]));

  const realGroups = owners
    .map((owner) => {
      const items = owner.organisationIds
        .map((id) => byOrgId.get(id))
        .filter((item): item is OrganisationCampaignItem => item !== undefined);
      const uniqueStaff = Array.from(new Set(items.flatMap((item) => item.staffNames)));
      return {
        owner: { id: owner.id, name: owner.name, email: owner.email },
        staffNames: uniqueStaff,
        items,
      };
    })
    .filter((group) => group.items.length > 0);

  return [...realGroups, ...PREVIEW_OWNER_GROUPS];
}

/**
 * Hierarchical Campaign Directory (`/admin/campaign`):
 * - Parent folder rows: Client owners (e.g. Farzana Akter, Tariqul Alam, Nadia Rahman). Clicking
 *   anywhere on the parent row expands or collapses its nested child campaigns.
 * - Child rows: Each business/campaign under that client (e.g. Kanchan Bake House, Kanchan
 *   Catering). Clicking a child name opens its 5-step Campaign Workspace (`/admin/campaign?client={id}`).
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
      const ownerMatches =
        !normalizedQuery ||
        group.owner.name.toLowerCase().includes(normalizedQuery) ||
        group.owner.email.toLowerCase().includes(normalizedQuery) ||
        group.staffNames.some((name) => name.toLowerCase().includes(normalizedQuery));

      const visibleItems = group.items.filter((item) => {
        if (statusFilter !== 'all' && itemStatusCategory(item) !== statusFilter) {
          return false;
        }
        if (!normalizedQuery || ownerMatches) return true;
        return (
          item.name.toLowerCase().includes(normalizedQuery) ||
          item.city.toLowerCase().includes(normalizedQuery) ||
          (item.campaignName?.toLowerCase().includes(normalizedQuery) ?? false) ||
          (item.offer?.toLowerCase().includes(normalizedQuery) ?? false)
        );
      });

      return visibleItems.length > 0 ? { ...group, visibleItems } : null;
    })
    .filter((group): group is ClientOwnerGroup & { visibleItems: OrganisationCampaignItem[] } =>
      Boolean(group),
    );

  const totalClients = query.data.length;
  const totalCampaigns = query.data.reduce((sum, group) => sum + group.items.length, 0);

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
          {t('directory.summary', { clients: totalClients, campaigns: totalCampaigns })}
        </Badge>
      </div>

      {/* Grouped expandable client owner cards */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          {t('directory.noMatches')}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredGroups.map((group) => {
            const expanded = !collapsedIds[group.owner.id];
            const staffLabel =
              group.staffNames.length > 0 ? group.staffNames.join(', ') : labels('unassigned');
            const liveCount = group.items.filter((item) => item.campaignStatus === 'live').length;

            return (
              <section
                key={group.owner.id}
                aria-label={group.owner.name}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                {/* Full-width clickable parent folder row (Client name) */}
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleGroup(group.owner.id)}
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
                          {group.owner.name}
                        </span>
                        <span className="truncate rounded-md border border-border bg-background/70 px-1.5 py-0.5 text-xs text-muted-foreground">
                          {group.owner.email}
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
                      {t('directory.campaignCount', { count: group.items.length })}
                    </Badge>
                    {liveCount > 0 ? (
                      <Badge variant="success" className="tabular-nums">
                        {t('directory.liveCount', { count: liveCount })}
                      </Badge>
                    ) : null}
                  </div>
                </button>

                {/* Indented child campaign rows with tree connector lines */}
                {expanded ? (
                  <div className="border-t border-border/80 bg-background/40 px-4 py-2">
                    <ul className="relative ml-3.5 border-l border-border/80 pl-5">
                      {group.visibleItems.map((item) => {
                        const statusBadgeVariant =
                          item.campaignStatus === 'live' ? 'success' : 'neutral';
                        const statusText = item.campaignStatus
                          ? campaignStatusT(item.campaignStatus)
                          : item.runStage
                            ? labels(`runStage.${item.runStage}`)
                            : labels('runStage.none');
                        const dateText = item.publishedAt
                          ? t('directory.publishedDate', {
                              date: format.dateTime(new Date(item.publishedAt), {
                                dateStyle: 'medium',
                              }),
                            })
                          : item.startedAt
                            ? t('directory.startedDate', {
                                date: format.dateTime(new Date(item.startedAt), {
                                  dateStyle: 'medium',
                                }),
                              })
                            : null;

                        return (
                          <li
                            key={item.id}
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
                                  {item.previewOnly ? (
                                    <span className="truncate text-sm font-medium text-foreground">
                                      {item.name}
                                    </span>
                                  ) : (
                                    <Link
                                      href={`/admin/campaign?client=${item.id}`}
                                      className="truncate text-sm font-medium text-foreground underline-offset-4 hover:underline"
                                    >
                                      {item.name}
                                    </Link>
                                  )}
                                  {item.runNumber !== null ? (
                                    <span className="shrink-0 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground">
                                      {t('runBadge', { number: item.runNumber })}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin aria-hidden="true" className="size-3 shrink-0" />
                                    {item.city}
                                  </span>
                                  {item.budget !== null && item.durationDays !== null ? (
                                    <span className="tabular-nums">
                                      <Money amount={item.budget} /> ·{' '}
                                      {t('directory.budgetDuration', {
                                        days: item.durationDays,
                                      })}
                                    </span>
                                  ) : null}
                                  {dateText ? (
                                    <span className="tabular-nums">{dateText}</span>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <Badge
                                variant={item.metaStatus === 'connected' ? 'success' : 'neutral'}
                              >
                                {labels(`metaStatus.${item.metaStatus}`)}
                              </Badge>
                              <Badge variant={statusBadgeVariant}>{statusText}</Badge>
                              {item.previewOnly ? (
                                <span
                                  aria-hidden="true"
                                  className="inline-flex size-8 items-center justify-center text-muted-foreground/50"
                                >
                                  <ArrowUpRight className="size-4" />
                                </span>
                              ) : (
                                <Link
                                  href={`/admin/campaign?client=${item.id}`}
                                  aria-label={t('directory.openWorkspace', {
                                    name: item.name,
                                  })}
                                  className={cn(
                                    buttonVariants({ variant: 'ghost', size: 'icon' }),
                                    'size-8 text-muted-foreground hover:text-foreground',
                                  )}
                                >
                                  <ArrowUpRight aria-hidden="true" className="size-4" />
                                </Link>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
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
