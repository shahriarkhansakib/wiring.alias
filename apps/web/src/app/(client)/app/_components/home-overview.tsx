'use client';

import type {
  BdtAmount,
  Brief,
  BudgetPlan,
  Campaign,
  CampaignMetrics,
  ClientOrganisation,
  CreativeSet,
  MetaConnection,
  Run,
} from '@alias/contracts';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Circle,
  Clock,
  Eye,
  FileText,
  History,
  Hourglass,
  Images,
  Loader2,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  PiggyBank,
  PlugZap,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getBrief } from '@/lib/data/briefs';
import { listCampaignsWithMetrics } from '@/lib/data/campaigns';
import { getCreativeSet } from '@/lib/data/creatives';
import { getMetaConnection } from '@/lib/data/meta';
import { getPlan } from '@/lib/data/plans';
import {
  getHomeOverview,
  listWorkspaceSummaries,
  type NextAction,
  type ProgressStep,
  type RunProgress,
} from '@/lib/data/progress';
import { getCurrentRun } from '@/lib/data/runs';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

type GreetingPeriod = 'greeting' | 'morning' | 'afternoon' | 'evening';

function getGreetingPeriod(hour: number): GreetingPeriod {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

type WorkflowStatus =
  | 'not_started'
  | 'in_progress'
  | 'awaiting_human_review'
  | 'awaiting_client_approval'
  | 'completed'
  | 'needs_attention';

type WorkflowStageKey = 'intake' | 'planning' | 'creatives' | 'publishing';

type WorkflowStage = {
  key: WorkflowStageKey;
  status: WorkflowStatus;
  active: boolean;
  action: { key: 'review' | 'connectMeta' | 'viewResults' | 'openChat'; href: string } | null;
};

type CampaignCardStatus =
  | 'not_started'
  | 'in_progress'
  | 'in_review'
  | 'awaiting_approval'
  | 'needs_attention'
  | 'active'
  | 'completed';

type BusinessDashboardItem = {
  organisation: ClientOrganisation;
  hasRun: boolean;
  step: ProgressStep;
  progress: RunProgress;
  run: Run | null;
  brief: Brief | null;
  plan: BudgetPlan | null;
  creatives: CreativeSet | null;
  meta: MetaConnection;
  latestCampaign: Campaign | null;
  latestMetrics: CampaignMetrics | null;
  totalBudget: BdtAmount | null;
  durationDays: number | null;
  totalSpent: BdtAmount;
  activeCampaignCount: number;
  needsClientAction: boolean;
  completedWorkflowStages: number;
  cardStatus: CampaignCardStatus;
};

/** Derives the 4-stage AI Marketing Workflow strictly separating AI work, human review, and client approval. */
function buildWorkflowStages(
  organisationId: string,
  progress: RunProgress,
  run: Run | null,
  brief: Brief | null,
  plan: BudgetPlan | null,
  creatives: CreativeSet | null,
  meta: MetaConnection,
  campaign: Campaign | null,
): WorkflowStage[] {
  const { step, nextAction } = progress;

  // Stage 1: S1 — Client Intake & Brief
  let intakeStatus: WorkflowStatus = 'not_started';
  let intakeAction: WorkflowStage['action'] = null;
  if (!run) {
    if (nextAction.kind === 'chat') {
      intakeStatus = 'in_progress';
      intakeAction = { key: 'openChat', href: '/app/chat' };
    }
  } else if (run.stage === 'intake') {
    intakeStatus = 'in_progress';
    intakeAction = { key: 'openChat', href: '/app/chat' };
  } else if (run.stage === 'brief') {
    if (brief?.status === 'client_review') {
      intakeStatus = 'awaiting_client_approval';
      intakeAction = { key: 'review', href: `/app/campaigns?org=${organisationId}&step=brief` };
    } else if (brief?.status === 'approved') {
      intakeStatus = 'completed';
    } else {
      intakeStatus = 'awaiting_human_review';
    }
  } else {
    intakeStatus = 'completed';
  }

  // Stage 2: AG-4 — Budget Planning
  let planningStatus: WorkflowStatus = 'not_started';
  let planningAction: WorkflowStage['action'] = null;
  if (run && run.stage !== 'intake' && run.stage !== 'brief') {
    if (run.stage === 'plan') {
      if (plan?.status === 'client_review') {
        planningStatus = 'awaiting_client_approval';
        planningAction = { key: 'review', href: `/app/campaigns?org=${organisationId}&step=plan` };
      } else if (plan?.status === 'approved') {
        planningStatus = 'completed';
      } else {
        planningStatus = 'awaiting_human_review';
      }
    } else {
      planningStatus = 'completed';
    }
  }

  // Stage 3: S2 — Creative Development
  let creativesStatus: WorkflowStatus = 'not_started';
  let creativesAction: WorkflowStage['action'] = null;
  if (
    run &&
    (run.stage === 'creatives' ||
      run.stage === 'publishing' ||
      run.stage === 'live' ||
      run.stage === 'results')
  ) {
    if (run.stage === 'creatives') {
      if (creatives?.status === 'client_review') {
        creativesStatus = 'awaiting_client_approval';
        creativesAction = {
          key: 'review',
          href: `/app/campaigns?org=${organisationId}&step=creatives`,
        };
      } else if (creatives?.status === 'approved') {
        creativesStatus = 'completed';
      } else {
        creativesStatus = 'awaiting_human_review';
      }
    } else {
      creativesStatus = 'completed';
    }
  }

  // Stage 4: S3 — Publishing & Insights
  let publishingStatus: WorkflowStatus = 'not_started';
  let publishingAction: WorkflowStage['action'] = null;
  if (run && (run.stage === 'publishing' || run.stage === 'live' || run.stage === 'results')) {
    if (run.stage === 'publishing') {
      if (meta.status !== 'connected') {
        publishingStatus = 'needs_attention';
        publishingAction = { key: 'connectMeta', href: '/app/settings' };
      } else {
        publishingStatus = 'awaiting_human_review';
      }
    } else if (run.stage === 'live' || step === 'live') {
      publishingStatus = 'in_progress';
      if (campaign) {
        publishingAction = { key: 'viewResults', href: `/app/campaigns/${campaign.id}` };
      }
    } else {
      publishingStatus = 'completed';
      if (campaign) {
        publishingAction = { key: 'viewResults', href: `/app/campaigns/${campaign.id}` };
      }
    }
  }

  const activeKey: WorkflowStageKey | null = !run
    ? nextAction.kind === 'chat'
      ? 'intake'
      : null
    : run.stage === 'intake' || run.stage === 'brief'
      ? 'intake'
      : run.stage === 'plan'
        ? 'planning'
        : run.stage === 'creatives'
          ? 'creatives'
          : 'publishing';

  return [
    { key: 'intake', status: intakeStatus, active: activeKey === 'intake', action: intakeAction },
    {
      key: 'planning',
      status: planningStatus,
      active: activeKey === 'planning',
      action: planningAction,
    },
    {
      key: 'creatives',
      status: creativesStatus,
      active: activeKey === 'creatives',
      action: creativesAction,
    },
    {
      key: 'publishing',
      status: publishingStatus,
      active: activeKey === 'publishing',
      action: publishingAction,
    },
  ];
}

function deriveCardStatus(
  progress: RunProgress,
  campaign: Campaign | null,
  hasRun: boolean,
): CampaignCardStatus {
  if (!hasRun) return 'not_started';
  if (progress.nextAction.kind === 'review') return 'awaiting_approval';
  if (progress.nextAction.kind === 'connect_meta') return 'needs_attention';
  if (progress.nextAction.kind === 'preparing' || progress.nextAction.kind === 'publishing') {
    return 'in_review';
  }
  if (campaign?.status === 'live') return 'active';
  if (campaign?.status === 'ended' || progress.step === 'results') return 'completed';
  return 'in_progress';
}

/** Reads real dashboard overview, per-business metrics, and workflow stages for the client. */
async function readHome() {
  const session = await getSession();
  const { selectedOrganisationId, persona } = session;
  if (!selectedOrganisationId) return null;

  const [overview, workspaces] = await Promise.all([
    getHomeOverview(selectedOrganisationId),
    listWorkspaceSummaries(),
  ]);

  const businesses: BusinessDashboardItem[] = await Promise.all(
    workspaces.map(async (ws) => {
      const [wsOverview, run, campaignsWithMetrics, meta] = await Promise.all([
        ws.organisation.id === selectedOrganisationId
          ? Promise.resolve(overview)
          : getHomeOverview(ws.organisation.id),
        getCurrentRun(ws.organisation.id),
        listCampaignsWithMetrics(ws.organisation.id),
        getMetaConnection(ws.organisation.id),
      ]);

      const [brief, plan, creatives] = run
        ? await Promise.all([getBrief(run.id), getPlan(run.id), getCreativeSet(run.id)])
        : [null, null, null];

      const latest = campaignsWithMetrics[0] ?? null;
      const totalSpent = campaignsWithMetrics.reduce(
        (sum, entry) => sum + (entry.metrics?.spend ?? 0),
        0,
      );
      const activeCampaignCount = campaignsWithMetrics.filter(
        (entry) => entry.campaign.status === 'live',
      ).length;

      const stages = buildWorkflowStages(
        ws.organisation.id,
        wsOverview.progress,
        run,
        brief,
        plan,
        creatives,
        meta,
        latest?.campaign ?? null,
      );
      const completedWorkflowStages = stages.filter((s) => s.status === 'completed').length;
      const needsClientAction =
        wsOverview.progress.nextAction.kind === 'review' ||
        wsOverview.progress.nextAction.kind === 'connect_meta';

      return {
        organisation: ws.organisation,
        hasRun: ws.hasRun,
        step: ws.step,
        progress: wsOverview.progress,
        run,
        brief,
        plan,
        creatives,
        meta,
        latestCampaign: latest?.campaign ?? null,
        latestMetrics: latest?.metrics ?? null,
        totalBudget: latest?.campaign.budget ?? wsOverview.snapshot?.budget ?? null,
        durationDays: wsOverview.snapshot?.durationDays ?? null,
        totalSpent,
        activeCampaignCount,
        needsClientAction,
        completedWorkflowStages,
        cardStatus: deriveCardStatus(wsOverview.progress, latest?.campaign ?? null, ws.hasRun),
      };
    }),
  );

  const activeBusiness =
    businesses.find((item) => item.organisation.id === selectedOrganisationId) ??
    businesses[0] ??
    null;

  const activeWorkflow = activeBusiness
    ? buildWorkflowStages(
        activeBusiness.organisation.id,
        activeBusiness.progress,
        activeBusiness.run,
        activeBusiness.brief,
        activeBusiness.plan,
        activeBusiness.creatives,
        activeBusiness.meta,
        activeBusiness.latestCampaign,
      )
    : [];

  return {
    personaName: persona?.name ?? null,
    selectedOrganisationId,
    overview,
    businesses,
    activeBusiness,
    activeWorkflow,
  };
}

const STEP_LABEL = {
  chat: 'chat',
  brief: 'brief',
  plan: 'plan',
  creatives: 'creatives',
  connect_meta: 'connectMeta',
  live: 'live',
  results: 'results',
} as const satisfies Record<ProgressStep, string>;

type ActionWithLink =
  | 'chat'
  | 'noConversation'
  | 'reviewBrief'
  | 'reviewPlan'
  | 'reviewCreatives'
  | 'connectMeta'
  | 'live'
  | 'results';

type NextActionView = {
  key: ActionWithLink | `preparing${'Brief' | 'Plan' | 'Creatives'}` | 'publishing';
  link: { key: ActionWithLink; href: string } | null;
  chatLink: boolean;
};

const PREPARING_KEY = {
  brief: 'preparingBrief',
  plan: 'preparingPlan',
  creatives: 'preparingCreatives',
} as const;
const REVIEW_KEY = {
  brief: 'reviewBrief',
  plan: 'reviewPlan',
  creatives: 'reviewCreatives',
} as const;

function withLink(key: ActionWithLink, href: string): NextActionView {
  return { key, link: { key, href }, chatLink: false };
}

const ACTION_ICON: Record<NextActionView['key'], LucideIcon> = {
  chat: MessagesSquare,
  noConversation: MessagesSquare,
  preparingBrief: Hourglass,
  preparingPlan: Hourglass,
  preparingCreatives: Hourglass,
  publishing: Hourglass,
  reviewBrief: FileText,
  reviewPlan: PiggyBank,
  reviewCreatives: Images,
  connectMeta: PlugZap,
  live: Megaphone,
  results: TrendingUp,
};

const WORKFLOW_ICON: Record<WorkflowStatus, LucideIcon> = {
  not_started: Circle,
  in_progress: Loader2,
  completed: Check,
  awaiting_human_review: Eye,
  awaiting_client_approval: Clock,
  needs_attention: AlertCircle,
};

function viewOf(action: NextAction, organisationId: string): NextActionView {
  switch (action.kind) {
    case 'chat':
      return withLink('chat', '/app/chat');
    case 'no_conversation':
      return withLink('noConversation', '/app/chat');
    case 'preparing':
      return { key: PREPARING_KEY[action.output], link: null, chatLink: action.output === 'brief' };
    case 'review':
      return withLink(
        REVIEW_KEY[action.output],
        `/app/campaigns?org=${organisationId}&step=${action.output}`,
      );
    case 'connect_meta':
      return withLink('connectMeta', '/app/settings');
    case 'publishing':
      return { key: 'publishing', link: null, chatLink: false };
    case 'live':
      return withLink('live', `/app/campaigns/${action.campaignId}`);
    case 'results':
      return withLink('results', `/app/campaigns/${action.campaignId}`);
  }
}

function stageBadgeVariant(step: ProgressStep, hasRun: boolean): 'success' | 'primary' | 'neutral' {
  if (!hasRun) return 'neutral';
  if (step === 'live' || step === 'results') return 'success';
  return 'primary';
}

function workflowStatusVariant(status: WorkflowStatus): 'success' | 'warning' | 'info' | 'neutral' {
  switch (status) {
    case 'completed':
      return 'success';
    case 'awaiting_client_approval':
    case 'needs_attention':
      return 'warning';
    case 'in_progress':
      return 'info';
    case 'awaiting_human_review':
    case 'not_started':
      return 'neutral';
  }
}

function workflowNodeClasses(status: WorkflowStatus, active: boolean): string {
  if (status === 'completed') {
    return 'border-success/40 bg-success/10 text-success';
  }
  if (status === 'needs_attention' || status === 'awaiting_client_approval') {
    return 'border-warning/40 bg-warning/10 text-warning';
  }
  if (status === 'in_progress') {
    return 'border-info/40 bg-info/10 text-info';
  }
  if (active) {
    return 'border-primary/50 bg-primary/10 text-foreground';
  }
  return 'border-border bg-muted text-muted-foreground';
}

function campaignCardBadgeVariant(
  status: CampaignCardStatus,
): 'success' | 'warning' | 'info' | 'neutral' {
  switch (status) {
    case 'active':
    case 'completed':
      return 'success';
    case 'awaiting_approval':
    case 'needs_attention':
      return 'warning';
    case 'in_progress':
    case 'in_review':
      return 'info';
    case 'not_started':
      return 'neutral';
  }
}

/**
 * Client Home Dashboard (`/app`): AI Marketing Workspace answering what is happening,
 * what needs client attention, and what Alias is currently working on.
 */
export function HomeOverview({ title }: { title: string }) {
  const t = useTranslations('clientHome');
  const format = useFormatter();
  const router = useRouter();
  const home = useDemoQuery(readHome, []);
  const [greetingPeriod, setGreetingPeriod] = useState<GreetingPeriod>('greeting');

  useEffect(() => {
    setGreetingPeriod(getGreetingPeriod(new Date().getHours()));
  }, []);

  if (home.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <ErrorState message={t('loadError')} onRetry={home.retry} />
      </div>
    );
  }
  if (home.status === 'loading' || home.data === null) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <LoadingState />
      </div>
    );
  }

  const {
    personaName,
    selectedOrganisationId,
    overview,
    businesses,
    activeBusiness,
    activeWorkflow,
  } = home.data;
  const { progress, snapshot, activity } = overview;
  const { step, nextAction } = progress;
  const view = viewOf(nextAction, selectedOrganisationId);
  const ActionIcon = ACTION_ICON[view.key];
  const needsClientAction = view.link !== null;
  const firstName = personaName?.trim().split(/\s+/)[0] ?? null;

  // Aggregate real KPI metrics across visible businesses
  const totalBudget = businesses.reduce((sum, item) => sum + (item.totalBudget ?? 0), 0);
  const hasAnyBudget = businesses.some((item) => item.totalBudget !== null);
  const totalSpent = businesses.reduce((sum, item) => sum + item.totalSpent, 0);
  const activeCampaignsTotal = businesses.reduce((sum, item) => sum + item.activeCampaignCount, 0);
  const pendingApprovalsTotal = businesses.filter((item) => item.needsClientAction).length;

  async function handleSwitchBusiness(organisationId: string) {
    if (organisationId === selectedOrganisationId) return;
    await selectOrganisation({ organisationId });
  }

  async function openCampaign(item: BusinessDashboardItem) {
    await selectOrganisation({ organisationId: item.organisation.id });
    if (item.latestCampaign) {
      router.push(`/app/campaigns/${item.latestCampaign.id}`);
      return;
    }
    router.push(`/app/campaigns?org=${item.organisation.id}`);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* A. Dashboard Header */}
      <header className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="sr-only">{title}</h1>
          <p className="text-xl leading-tight font-semibold tracking-tight text-foreground">
            {firstName ? t(`header.${greetingPeriod}`, { name: firstName }) : title}
          </p>
          <p className="text-sm text-muted-foreground">{t('header.subtitle')}</p>
        </div>

        {businesses.length > 1 ? (
          <div className="shrink-0">
            <Select
              value={selectedOrganisationId}
              onValueChange={(value) => {
                if (value) void handleSwitchBusiness(value);
              }}
            >
              <SelectTrigger
                aria-label={t('header.workspaceLabel')}
                className="h-9 min-w-[12.5rem] bg-card text-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {businesses.map((item) => (
                  <SelectItem key={item.organisation.id} value={item.organisation.id}>
                    {item.organisation.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </header>

      {/* B. Priority / Needs Your Attention */}
      <section aria-labelledby="next-step-title" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="next-step-title"
            className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            {t('nextStep')}
          </h2>
          <div className="flex items-center gap-2">
            {activeBusiness ? (
              <span className="text-xs font-medium text-muted-foreground">
                {activeBusiness.organisation.name}
              </span>
            ) : null}
            <Badge
              data-testid="current-stage-badge"
              variant={stageBadgeVariant(step, snapshot !== null)}
            >
              {t(`steps.${STEP_LABEL[step]}`)}
            </Badge>
          </div>
        </div>

        <Card
          className={cn(
            'py-0 transition-colors',
            needsClientAction ? 'border-primary/35' : 'border-border',
          )}
        >
          <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border',
                  needsClientAction
                    ? 'border-primary/25 bg-primary/10 text-primary'
                    : 'border-border bg-muted text-muted-foreground',
                )}
              >
                <ActionIcon className="size-4" />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base leading-snug font-semibold text-card-foreground">
                    {t(`actions.${view.key}.title`)}
                  </h3>
                  {nextAction.kind === 'review' ? (
                    <ApprovalStatusBadge status={nextAction.status} />
                  ) : null}
                </div>
                <p className="max-w-prose text-sm text-muted-foreground">
                  {t(`actions.${view.key}.description`)}
                </p>
              </div>
            </div>

            {view.link || view.chatLink ? (
              <div className="flex shrink-0 flex-wrap gap-2.5 sm:justify-end">
                {view.link ? (
                  <Link href={view.link.href} className={buttonVariants({ size: 'md' })}>
                    {t(`actions.${view.link.key}.link`)}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                ) : null}
                {view.chatLink ? (
                  <Link
                    href="/app/chat"
                    className={buttonVariants({ variant: 'outline', size: 'md' })}
                  >
                    {t('actions.chat.link')}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </Card>
      </section>

      {/* C. Business Overview Metrics */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="py-0">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">{t('kpis.totalBudget')}</p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              {hasAnyBudget ? <Money amount={totalBudget} compact /> : t('kpis.noBudgetYet')}
            </p>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{t('kpis.ofBusinesses', { count: businesses.length })}</span>
              {!hasAnyBudget ? (
                <Link
                  href="/app/chat"
                  className="font-medium text-foreground underline-offset-4 transition-colors hover:underline"
                >
                  {t('kpis.setBudgetLink')}
                </Link>
              ) : null}
            </div>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">{t('kpis.totalSpent')}</p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              <Money amount={totalSpent} compact />
            </p>
            <p className="text-xs text-muted-foreground">
              {totalSpent > 0
                ? t('kpis.ofBusinesses', { count: businesses.length })
                : t('kpis.noSpendYet')}
            </p>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">{t('kpis.activeCampaigns')}</p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              {activeCampaignsTotal}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('kpis.ofBusinesses', { count: businesses.length })}
            </p>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t('kpis.pendingApprovals')}
            </p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              {pendingApprovalsTotal}
            </p>
            <p className="text-xs text-muted-foreground">
              {pendingApprovalsTotal > 0 ? t('kpis.actionRequired') : t('kpis.allCaughtUp')}
            </p>
          </div>
        </Card>
      </div>

      {/* D. AI Marketing Workflow — Visually Connected Stepper */}
      <section aria-labelledby="ai-workflow-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ai-workflow-title" className="text-sm font-semibold text-foreground">
            {t('workflow.title')}
          </h2>
          {activeBusiness ? (
            <span className="text-xs text-muted-foreground">
              {t('workflow.subtitle', { business: activeBusiness.organisation.name })}
            </span>
          ) : null}
        </div>

        <Card className="py-0">
          <CardContent className="p-4 sm:p-5">
            <ol className="grid gap-5 lg:grid-cols-4 lg:gap-0">
              {activeWorkflow.map((stage, index) => {
                const StatusIcon = WORKFLOW_ICON[stage.status];
                const isLast = index === activeWorkflow.length - 1;
                const isComplete = stage.status === 'completed';

                return (
                  <li
                    key={stage.key}
                    className={cn(
                      'relative flex gap-3.5 lg:flex-col lg:gap-3 lg:px-4 lg:first:pl-0 lg:last:pr-0',
                      !isLast &&
                        'pb-5 before:absolute before:top-8 before:bottom-0 before:left-3.5 before:w-px before:bg-border lg:pb-0 lg:before:hidden',
                    )}
                  >
                    {/* Node + Desktop Horizontal Connector */}
                    <div className="relative flex shrink-0 items-center lg:w-full">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors',
                          workflowNodeClasses(stage.status, stage.active),
                        )}
                      >
                        <StatusIcon
                          className={cn(
                            'size-3.5',
                            stage.status === 'in_progress' && 'animate-spin',
                          )}
                        />
                      </span>
                      {!isLast ? (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'hidden h-px flex-1 lg:ml-2 lg:block',
                            isComplete ? 'bg-success/40' : 'bg-border',
                          )}
                        />
                      ) : null}
                    </div>

                    {/* Stage Details */}
                    <div
                      className={cn(
                        'flex min-w-0 flex-1 flex-col justify-between gap-2.5 rounded-lg p-2.5 transition-colors lg:p-3',
                        stage.active
                          ? 'border border-primary/35 bg-muted/35'
                          : 'border border-transparent',
                      )}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-muted-foreground">
                            {t(`workflow.stages.${stage.key}.code`)}
                          </span>
                          <h3 className="truncate text-sm font-semibold text-card-foreground">
                            {t(`workflow.stages.${stage.key}.name`)}
                          </h3>
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {t(`workflow.stages.${stage.key}.description`)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <Badge variant={workflowStatusVariant(stage.status)}>
                          {t(`workflow.statuses.${stage.status}`)}
                        </Badge>
                        {stage.action ? (
                          <Link
                            href={stage.action.href}
                            className="inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 transition-colors hover:underline"
                          >
                            <span>{t(`workflow.actions.${stage.action.key}`)}</span>
                            <ArrowUpRight aria-hidden="true" className="size-3.5" />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      </section>

      {/* E. Campaign Overview + F. Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Campaign Overview */}
        <section
          aria-labelledby="campaign-overview-title"
          className="flex flex-col gap-3 lg:col-span-7"
        >
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2 id="campaign-overview-title" className="text-sm font-semibold text-foreground">
                {t('campaigns.title')}
              </h2>
              <p className="text-xs text-muted-foreground">{t('campaigns.subtitle')}</p>
            </div>
            <Link
              href="/app/campaigns"
              className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t('overview.viewAll')}
            </Link>
          </div>

          {businesses.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title={t('campaigns.emptyTitle')}
              description={t('campaigns.emptyDescription')}
              action={
                <Link href="/app/chat" className={buttonVariants({ size: 'sm' })}>
                  {t('actions.chat.link')}
                </Link>
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {businesses.map((item) => {
                const hasMetadata = item.hasRun || item.totalBudget !== null;
                return (
                  <Card
                    key={item.organisation.id}
                    className="py-0 transition-colors hover:border-foreground/20"
                  >
                    <div className="flex flex-col gap-2.5 p-4">
                      {/* Row 1: Business name + Status + View details */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-card-foreground">
                            {item.organisation.name}
                          </h3>
                          <Badge variant={campaignCardBadgeVariant(item.cardStatus)}>
                            {t(`campaigns.statuses.${item.cardStatus}`)}
                          </Badge>
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void openCampaign(item)}
                          className="shrink-0"
                        >
                          <span>{t('campaigns.viewDetails')}</span>
                          <ArrowUpRight aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>

                      {/* Row 2: Business description / campaign objective */}
                      <p className="text-xs text-muted-foreground">
                        {item.brief?.goal ??
                          `${item.organisation.industry} · ${item.organisation.city}`}
                      </p>

                      {/* Row 3: Available campaign metadata + progress */}
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-2.5 text-xs">
                        {hasMetadata ? (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            {item.totalBudget !== null ? (
                              <span>
                                <span className="text-muted-foreground">
                                  {t('campaigns.budget')}:{' '}
                                </span>
                                <span className="font-medium text-card-foreground">
                                  <Money amount={item.totalBudget} compact />
                                </span>
                              </span>
                            ) : null}
                            {item.durationDays !== null ? (
                              <span className="text-muted-foreground tabular-nums">
                                {t('snapshot.durationValue', { days: item.durationDays })}
                              </span>
                            ) : null}
                            <span className="text-muted-foreground">{t('campaigns.platform')}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">{t('campaigns.notStarted')}</span>
                        )}

                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground tabular-nums">
                            {t('campaigns.progress', {
                              done: item.completedWorkflowStages,
                              total: 4,
                            })}
                          </span>
                          <div aria-hidden="true" className="flex items-center gap-1">
                            {[0, 1, 2, 3].map((slot) => (
                              <span
                                key={slot}
                                className={cn(
                                  'h-1.5 w-3.5 rounded-full',
                                  slot < item.completedWorkflowStages ? 'bg-primary' : 'bg-muted',
                                )}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Activity */}
        <section
          aria-labelledby="recent-activity-title"
          className="flex flex-col gap-3 lg:col-span-5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2 id="recent-activity-title" className="text-sm font-semibold text-foreground">
                {t('activity.title')}
              </h2>
              {activeBusiness ? (
                <p className="text-xs text-muted-foreground">{activeBusiness.organisation.name}</p>
              ) : null}
            </div>
            <Link
              href="/app/history"
              className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t('activity.viewAll')}
            </Link>
          </div>

          <Card className="py-0">
            <CardContent className="p-4">
              {activity.length === 0 ? (
                <div className="flex items-start gap-3 py-1">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground"
                  >
                    <History className="size-4" />
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm font-medium text-card-foreground">
                      {t('activity.emptyTitle')}
                    </p>
                    <p className="text-xs text-muted-foreground">{t('activity.empty')}</p>
                  </div>
                </div>
              ) : (
                <ol className="relative flex flex-col gap-4 pl-4 before:absolute before:top-1.5 before:bottom-1.5 before:left-1 before:w-px before:bg-border">
                  {activity.map((item) => (
                    <li
                      key={`${item.kind}-${item.at}`}
                      className="relative flex items-start justify-between gap-3"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 -left-3.5 size-2 rounded-full bg-primary"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-card-foreground">
                          {t(`activity.items.${item.kind}`)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t(`activity.descriptions.${item.kind}`)}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {format.dateTime(new Date(item.at), { dateStyle: 'medium' })}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
