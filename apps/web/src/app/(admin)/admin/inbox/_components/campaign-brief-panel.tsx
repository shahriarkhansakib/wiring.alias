'use client';

import { type ClientFacts, formatBdt } from '@alias/contracts';
import { AlertCircle, CheckCircle2, MessagesSquare } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { coreRequirementsOf, inboxBriefOf } from '@/lib/data/client-facts';

type CampaignBriefPanelProps = {
  clientFacts: ClientFacts | null;
  canAsk: boolean;
  askDisabledLabel: string | null;
  askDisabledReason: string | null;
  onAskClient: (fieldLabel: string, question: string) => void;
};

/**
 * Read-only Campaign brief tab in the Inbox right panel: client-facts completion summary,
 * 6 core brief requirements, and all 20 structured fields across 9 sections with per-field
 * **Ask client** prefill actions.
 */
export function CampaignBriefPanel({
  clientFacts,
  canAsk,
  askDisabledLabel,
  askDisabledReason,
  onAskClient,
}: CampaignBriefPanelProps) {
  const t = useTranslations('adminInbox.brief');

  if (!clientFacts) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title={t('visitorEmptyTitle')}
        description={t('visitorEmptyDescription')}
      />
    );
  }

  const brief = inboxBriefOf(clientFacts);
  const core = coreRequirementsOf(clientFacts);

  return (
    <div className="flex flex-col gap-4">
      <Card size="sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            <h3>{t('headerEyebrow')}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {t('countProgress', { provided: brief.provided, total: brief.total })}
            </p>
            <Badge variant="neutral">{t('percent', { percent: brief.percent })}</Badge>
          </div>
          <div
            role="progressbar"
            aria-label={t('headerEyebrow')}
            aria-valuemin={0}
            aria-valuemax={brief.total}
            aria-valuenow={brief.provided}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{ width: `${brief.percent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            <h3>{t('coreTitle')}</h3>
          </CardTitle>
          <Badge variant={core.missing.length === 0 ? 'success' : 'neutral'}>
            {t('coreCount', { captured: core.captured, total: core.total })}
          </Badge>
        </CardHeader>
        <CardContent>
          {core.missing.length === 0 ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-success" />
              <span>{t('coreReady')}</span>
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-muted-foreground">{t('stillNeededLabel')}</p>
              <ul className="flex flex-wrap gap-1.5">
                {core.missing.map((req) => (
                  <li key={req}>
                    <Badge variant="neutral">{t(`coreRequirements.${req}`)}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {brief.sections.map((section) => (
        <Card key={section.id} size="sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              <h3>{t(`sections.${section.id}`)}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              {section.fields.map((field) => {
                const fieldLabel = t(`fields.${field.key}`);
                return (
                  <div
                    key={field.key}
                    className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{fieldLabel}</span>
                      {field.captured ? (
                        <Badge variant="success">
                          <CheckCircle2 aria-hidden="true" className="size-3" />
                          <span>{t('statusCaptured')}</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          <AlertCircle aria-hidden="true" className="size-3" />
                          <span>{t('statusNeedsInfo')}</span>
                        </Badge>
                      )}
                    </dt>
                    <dd className="text-xs">
                      {field.captured ? (
                        Array.isArray(field.value) ? (
                          <ul className="flex flex-wrap gap-1">
                            {field.value.map((item) => (
                              <li key={item}>
                                <Badge variant="neutral">{item}</Badge>
                              </li>
                            ))}
                          </ul>
                        ) : field.key === 'totalBudget' && typeof field.value === 'number' ? (
                          <span className="font-medium text-foreground">
                            {formatBdt(field.value)}
                          </span>
                        ) : (
                          <span className="font-medium text-foreground">{field.value}</span>
                        )
                      ) : (
                        <div className="flex flex-col items-start gap-2">
                          <p className="italic text-muted-foreground">{t('missingHint')}</p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!canAsk}
                            aria-label={
                              canAsk ? t('askClientAbout', { field: fieldLabel }) : undefined
                            }
                            title={askDisabledReason ?? undefined}
                            onClick={() => onAskClient(fieldLabel, t(`questions.${field.key}`))}
                          >
                            {canAsk ? t('askClient') : (askDisabledLabel ?? t('takeOverToAsk'))}
                          </Button>
                        </div>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
