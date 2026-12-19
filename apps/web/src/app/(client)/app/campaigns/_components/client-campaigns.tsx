'use client';

import {
  CAMPAIGN_NAME_MAX_LENGTH,
  CAMPAIGN_STEPS,
  type CampaignDto,
  type CampaignStep,
  ORGANISATION_NAME_MAX_LENGTH,
  type Organisation,
} from '@alias/contracts';
import { ArrowUpRight, Building2, Megaphone, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  ApiRequestError,
  createClientCampaign,
  createClientOrganisation,
  fetchClientCampaigns,
  fetchClientOrganisations,
  filterClientCampaigns,
  isApiUuid,
  readSelectedOrganisationId,
  writeSelectedOrganisationId,
} from '@/lib/client-campaigns-api';
import { cn } from '@/lib/utils';

type StepFilter = 'all' | CampaignStep;

type OrgsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; organisations: Organisation[] };

type CampaignsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; campaigns: CampaignDto[] };

function stepBadgeVariant(step: CampaignStep): 'success' | 'primary' | 'neutral' {
  if (step === 'live') return 'success';
  if (step === 'brief') return 'neutral';
  return 'primary';
}

/**
 * Client Campaigns list (`/app/campaigns`) wired to the real REST API:
 * - Reads the signed-in client's organisations (`GET /api/v1/organisations`).
 * - Allows switching workspaces (reloading `GET /api/v1/organisations/{id}/campaigns`).
 * - Supports creating a workspace when none exists and creating a campaign (`POST .../campaigns`).
 */
export function ClientCampaigns({ initialOrgId }: { initialOrgId?: string | null }) {
  const t = useTranslations('clientCampaigns');
  const format = useFormatter();
  const router = useRouter();

  const searchId = useId();
  const stepFilterId = useId();
  const workspaceSelectId = useId();
  const campaignNameId = useId();
  const campaignErrorId = useId();
  const workspaceNameId = useId();
  const workspaceErrorId = useId();

  const [orgsState, setOrgsState] = useState<OrgsState>({ status: 'loading' });
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(() =>
    isApiUuid(initialOrgId) ? initialOrgId : null,
  );
  const [campaignsState, setCampaignsState] = useState<CampaignsState>({ status: 'idle' });

  const [search, setSearch] = useState('');
  const [stepFilter, setStepFilter] = useState<StepFilter>('all');

  // Create campaign dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [campaignName, setCampaignName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Create workspace dialog (fallback when client has 0 organisations before B2.4)
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState('');
  const [createOrgError, setCreateOrgError] = useState<string | null>(null);
  const [creatingOrg, setCreatingOrg] = useState(false);

  const orgsReqRef = useRef(0);
  const campaignsReqRef = useRef(0);

  const loadOrganisations = useCallback(async () => {
    const reqId = ++orgsReqRef.current;
    setOrgsState({ status: 'loading' });
    try {
      const organisations = await fetchClientOrganisations();
      if (reqId !== orgsReqRef.current) return;
      setOrgsState({ status: 'ready', organisations });

      setSelectedOrgId((current) => {
        if (current && organisations.some((org) => org.id === current)) {
          return current;
        }
        const saved = readSelectedOrganisationId();
        if (saved && organisations.some((org) => org.id === saved)) {
          return saved;
        }
        const first = organisations[0]?.id ?? null;
        if (first) writeSelectedOrganisationId(first);
        return first;
      });
    } catch {
      if (reqId !== orgsReqRef.current) return;
      setOrgsState({ status: 'error' });
    }
  }, []);

  const loadCampaigns = useCallback(async (organisationId: string) => {
    const reqId = ++campaignsReqRef.current;
    setCampaignsState({ status: 'loading' });
    try {
      const campaigns = await fetchClientCampaigns(organisationId);
      if (reqId !== campaignsReqRef.current) return;
      setCampaignsState({ status: 'ready', campaigns });
    } catch {
      if (reqId !== campaignsReqRef.current) return;
      setCampaignsState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    void loadOrganisations();
    return () => {
      orgsReqRef.current += 1;
    };
  }, [loadOrganisations]);

  useEffect(() => {
    if (!selectedOrgId) {
      setCampaignsState({ status: 'idle' });
      return;
    }
    writeSelectedOrganisationId(selectedOrgId);
    void loadCampaigns(selectedOrgId);
    return () => {
      campaignsReqRef.current += 1;
    };
  }, [selectedOrgId, loadCampaigns]);

  function handleSelectWorkspace(nextOrgId: string) {
    setSelectedOrgId(nextOrgId);
    setSearch('');
    setStepFilter('all');
    router.replace(`/app/campaigns?org=${nextOrgId}`, { scroll: false });
  }

  async function handleCreateCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrgId || creating) return;

    const trimmed = campaignName.trim();
    if (!trimmed) {
      setCreateError(t('nameRequired'));
      return;
    }
    if (trimmed.length > CAMPAIGN_NAME_MAX_LENGTH) {
      setCreateError(t('nameTooLong', { max: CAMPAIGN_NAME_MAX_LENGTH }));
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const created = await createClientCampaign({
        organisationId: selectedOrgId,
        name: trimmed,
      });
      setCreateOpen(false);
      setCampaignName('');
      toast.success(t('createdToast'));
      router.push(`/app/campaigns/${created.id}?org=${selectedOrgId}`);
    } catch (error) {
      setCreateError(
        error instanceof ApiRequestError && error.message ? error.message : t('createError'),
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatingOrg) return;

    const trimmed = workspaceName.trim();
    if (!trimmed) {
      setCreateOrgError(t('workspaceNameRequired'));
      return;
    }
    if (trimmed.length > ORGANISATION_NAME_MAX_LENGTH) {
      setCreateOrgError(t('workspaceNameTooLong', { max: ORGANISATION_NAME_MAX_LENGTH }));
      return;
    }

    setCreatingOrg(true);
    setCreateOrgError(null);
    try {
      const created = await createClientOrganisation({ name: trimmed });
      setCreateOrgOpen(false);
      setWorkspaceName('');
      toast.success(t('workspaceCreated'));
      setOrgsState((prev) =>
        prev.status === 'ready'
          ? { status: 'ready', organisations: [...prev.organisations, created] }
          : { status: 'ready', organisations: [created] },
      );
      setSelectedOrgId(created.id);
      writeSelectedOrganisationId(created.id);
      router.replace(`/app/campaigns?org=${created.id}`, { scroll: false });
    } catch (error) {
      setCreateOrgError(
        error instanceof ApiRequestError && error.message
          ? error.message
          : t('createWorkspaceError'),
      );
    } finally {
      setCreatingOrg(false);
    }
  }

  if (orgsState.status === 'loading') {
    return <LoadingState />;
  }

  if (orgsState.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadOrganisations()} />;
  }

  const { organisations } = orgsState;

  if (organisations.length === 0) {
    return (
      <>
        <EmptyState
          icon={Building2}
          title={t('noWorkspaceTitle')}
          description={t('noWorkspaceDescription')}
          action={
            <Button
              type="button"
              onClick={() => {
                setCreateOrgError(null);
                setCreateOrgOpen(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('createWorkspaceButton')}
            </Button>
          }
        />

        <Dialog open={createOrgOpen} onOpenChange={setCreateOrgOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('createWorkspaceTitle')}</DialogTitle>
              <DialogDescription>{t('createWorkspaceDescription')}</DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => void handleCreateWorkspace(e)} noValidate className="space-y-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor={workspaceNameId}>{t('workspaceNameLabel')}</Label>
                <Input
                  id={workspaceNameId}
                  value={workspaceName}
                  onChange={(e) => {
                    setWorkspaceName(e.target.value);
                    if (createOrgError) setCreateOrgError(null);
                  }}
                  placeholder={t('workspaceNamePlaceholder')}
                  maxLength={ORGANISATION_NAME_MAX_LENGTH}
                  aria-invalid={createOrgError ? 'true' : undefined}
                  aria-describedby={createOrgError ? workspaceErrorId : undefined}
                  autoFocus
                />
                {createOrgError ? (
                  <p id={workspaceErrorId} className="text-xs text-destructive">
                    {createOrgError}
                  </p>
                ) : null}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOrgOpen(false)}
                  disabled={creatingOrg}
                >
                  {t('createCancel')}
                </Button>
                <Button type="submit" loading={creatingOrg}>
                  {t('createWorkspaceSubmit')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  const activeOrg = organisations.find((o) => o.id === selectedOrgId) ?? organisations[0] ?? null;

  return (
    <div className="flex flex-col gap-5">
      {/* Top toolbar: Workspace switcher + New campaign CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {organisations.length > 1 && activeOrg ? (
            <div className="flex items-center gap-2">
              <Label htmlFor={workspaceSelectId} className="text-sm text-muted-foreground">
                {t('workspaceLabel')}
              </Label>
              <Select
                value={activeOrg.id}
                onValueChange={(value) => {
                  if (value) handleSelectWorkspace(value);
                }}
              >
                <SelectTrigger id={workspaceSelectId} className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {organisations.map((org) => (
                    <SelectItem key={org.id} value={org.id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : activeOrg ? (
            <p className="text-sm font-medium text-muted-foreground">{activeOrg.name}</p>
          ) : null}
        </div>

        <Button
          type="button"
          onClick={() => {
            setCreateError(null);
            setCampaignName('');
            setCreateOpen(true);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('createButton')}
        </Button>
      </div>

      {/* Campaigns list states */}
      {campaignsState.status === 'loading' || campaignsState.status === 'idle' ? (
        <LoadingState />
      ) : campaignsState.status === 'error' ? (
        <ErrorState
          message={t('loadError')}
          onRetry={() => {
            if (selectedOrgId) void loadCampaigns(selectedOrgId);
          }}
        />
      ) : campaignsState.campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title={t('emptyTitle')}
          description={t('emptyApiDescription')}
          action={
            <Button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCampaignName('');
                setCreateOpen(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('createButton')}
            </Button>
          }
        />
      ) : (
        <CampaignsTable
          campaigns={campaignsState.campaigns}
          organisationId={activeOrg?.id ?? ''}
          search={search}
          onSearchChange={setSearch}
          stepFilter={stepFilter}
          onStepFilterChange={setStepFilter}
          searchId={searchId}
          stepFilterId={stepFilterId}
          formatDate={(iso) => format.dateTime(new Date(iso), { dateStyle: 'medium' })}
        />
      )}

      {/* Create campaign dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('createTitle')}</DialogTitle>
            <DialogDescription>{t('createDescription')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateCampaign(e)} noValidate className="space-y-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor={campaignNameId}>{t('nameLabel')}</Label>
              <Input
                id={campaignNameId}
                value={campaignName}
                onChange={(e) => {
                  setCampaignName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder={t('namePlaceholder')}
                maxLength={CAMPAIGN_NAME_MAX_LENGTH}
                aria-invalid={createError ? 'true' : undefined}
                aria-describedby={createError ? campaignErrorId : undefined}
                autoFocus
              />
              {createError ? (
                <p id={campaignErrorId} className="text-xs text-destructive">
                  {createError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                {t('createCancel')}
              </Button>
              <Button type="submit" loading={creating}>
                {t('createSubmit')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CampaignsTable({
  campaigns,
  organisationId,
  search,
  onSearchChange,
  stepFilter,
  onStepFilterChange,
  searchId,
  stepFilterId,
  formatDate,
}: {
  campaigns: readonly CampaignDto[];
  organisationId: string;
  search: string;
  onSearchChange: (next: string) => void;
  stepFilter: StepFilter;
  onStepFilterChange: (next: StepFilter) => void;
  searchId: string;
  stepFilterId: string;
  formatDate: (iso: string) => string;
}) {
  const t = useTranslations('clientCampaigns');
  const filtered = filterClientCampaigns(campaigns, { step: stepFilter, search });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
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
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('table.searchPlaceholder')}
              className="pl-9"
            />
          </div>

          <div className="w-40 shrink-0">
            <Label htmlFor={stepFilterId} className="sr-only">
              {t('table.stepLabel')}
            </Label>
            <Select
              value={stepFilter}
              onValueChange={(value) => {
                if (value) onStepFilterChange(value as StepFilter);
              }}
            >
              <SelectTrigger id={stepFilterId} aria-label={t('table.stepLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('table.steps.all')}</SelectItem>
                {CAMPAIGN_STEPS.map((step) => (
                  <SelectItem key={step} value={step}>
                    {t(`table.steps.${step}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Badge variant="neutral">{t('table.count', { count: filtered.length })}</Badge>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card/40 px-6 py-10 text-center text-sm text-muted-foreground">
          {t('table.noMatches')}
        </div>
      ) : (
        <Table label={t('table.label')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('table.columns.campaign')}</TableHead>
              <TableHead>{t('table.columns.step')}</TableHead>
              <TableHead>{t('table.columns.started')}</TableHead>
              <TableHead className="text-right">{t('table.columns.action')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((campaign) => {
              const href = `/app/campaigns/${campaign.id}?org=${organisationId}`;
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
                        {t('table.runBadge', { number: campaign.number })}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={stepBadgeVariant(campaign.step)}>
                      {t(`table.steps.${campaign.step}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {formatDate(campaign.startedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={href}
                      aria-label={t('table.openCampaign', { name: campaign.name })}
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
