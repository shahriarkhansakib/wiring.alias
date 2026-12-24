'use client';

import type { CampaignDto, CampaignStep, CreativeSetDto, Organisation } from '@alias/contracts';
import { Hourglass, Images } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { RequestChangesDialog } from '@/app/(client)/app/campaigns/_components/request-changes-dialog';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { CreativePreview } from '@/components/creative-preview';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  approveCreativeSet,
  fetchCreativeSets,
  latestCreativeSet,
  orderCreativeSetsNewestFirst,
  requestCreativeSetChanges,
} from '@/lib/creatives-api';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; sets: CreativeSetDto[] };

/**
 * Real API-backed Creatives step inside `/app/campaigns/[id]` 4-step workspace:
 * respects backend visibility (`staff_review` drafts never appear), renders clean empty/waiting
 * states with zero demo content, lets clients approve all or request changes with a required
 * comment, and shows earlier versions newest first.
 */
export function ClientCampaignCreativesStep({
  organisation,
  campaign,
  onApproved,
  onSelectStep,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
  onApproved?: () => Promise<void> | void;
  onSelectStep: (step: CampaignStep) => void;
}) {
  const t = useTranslations('clientCreatives');
  const workspaceT = useTranslations('clientCampaignWorkspace');
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const reqRef = useRef(0);

  const loadSets = useCallback(
    async (silent = false) => {
      const reqId = ++reqRef.current;
      if (!silent) setState({ status: 'loading' });
      try {
        const res = await fetchCreativeSets(organisation.id, campaign.id);
        if (reqId !== reqRef.current) return;
        setState({ status: 'ready', sets: res.items });
      } catch {
        if (reqId !== reqRef.current) return;
        setState({ status: 'error' });
      }
    },
    [organisation.id, campaign.id],
  );

  useEffect(() => {
    void loadSets(false);
    return () => {
      reqRef.current += 1;
    };
  }, [loadSets]);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadSets(false)} />;
  }

  const latest = latestCreativeSet(state.sets);
  if (!latest) {
    return (
      <EmptyState
        icon={Images}
        title={workspaceT('emptySteps.creatives.title')}
        description={workspaceT('emptySteps.creatives.description')}
      />
    );
  }

  if (latest.status === 'changes_requested') {
    return (
      <EmptyState
        icon={Hourglass}
        title={workspaceT('emptySteps.creatives.title')}
        description={t('waiting')}
      />
    );
  }

  const olderSets = orderCreativeSetsNewestFirst(state.sets).slice(1);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle>
            <h2>{t('countLine', { count: latest.creatives.length, version: latest.version })}</h2>
          </CardTitle>
          <ApprovalStatusBadge status={latest.status} />
        </div>
        <CardDescription>{organisation.name}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <ul
          aria-label={t('gridLabel')}
          className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {latest.creatives.map((creative) => (
            <li key={creative.id}>
              <CreativePreview creative={creative} />
            </li>
          ))}
        </ul>

        {latest.status === 'client_review' ? (
          <div className="flex flex-wrap items-center gap-3">
            <ApproveDialog
              label={t('approve')}
              title={t('approveTitle')}
              description={t('approveDescription', { count: latest.creatives.length })}
              confirmLabel={t('approveConfirm')}
              doneMessage={t('approved')}
              errorMessage={t('approveError')}
              onApprove={async () => {
                await approveCreativeSet(organisation.id, campaign.id, latest.id);
                await loadSets(true);
                await onApproved?.();
              }}
            />
            <RequestChangesDialog
              namespace="clientCreatives.requestChanges"
              onSubmit={async (comment) => {
                await requestCreativeSetChanges(organisation.id, campaign.id, latest.id, comment);
                await loadSets(true);
              }}
            />
          </div>
        ) : (
          <div>
            <Button type="button" variant="outline" onClick={() => onSelectStep('live')}>
              {t('nextStep')}
            </Button>
          </div>
        )}

        {olderSets.length > 0 ? (
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <ul className="flex flex-col gap-2 text-sm">
              {olderSets.map((set) => {
                const comment = set.approvals.find(
                  (entry) => entry.decision === 'changes_requested',
                )?.comment;
                return (
                  <li
                    key={set.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {t('countLine', { count: set.creatives.length, version: set.version })}
                      </span>
                      <ApprovalStatusBadge status={set.status} />
                    </div>
                    {comment ? (
                      <span className="text-xs text-muted-foreground">{comment}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
