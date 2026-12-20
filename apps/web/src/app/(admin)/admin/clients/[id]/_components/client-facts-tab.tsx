'use client';

import { type ClientFacts, formatBdt } from '@alias/contracts';
import { FileText } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CLIENT_FACTS_SECTIONS,
  type ClientFactFieldKey,
  countClientFacts,
  isClientFactProvided,
} from '@/lib/client-facts-helpers';
import { cn } from '@/lib/utils';

type ClientFactsTabProps = {
  clientFacts: ClientFacts | null;
  conversationId: string | null;
};

/**
 * Read-only Client facts tab on `/admin/clients/[id]`, displaying all 45 intake fields across 8
 * sections with `Client provided` / `Missing` badges and an **Ask in chat** link when facts are
 * missing.
 */
export function ClientFactsTab({ clientFacts, conversationId }: ClientFactsTabProps) {
  const t = useTranslations('adminClient.facts');
  const format = useFormatter();

  if (!clientFacts) {
    return (
      <EmptyState icon={FileText} title={t('emptyTitle')} description={t('emptyDescription')} />
    );
  }

  const counts = countClientFacts(clientFacts);
  const progressPercent = counts.total > 0 ? Math.round((counts.provided / counts.total) * 100) : 0;

  function renderValue(field: ClientFactFieldKey) {
    if (!clientFacts) return null;
    const value = clientFacts[field];
    if (!isClientFactProvided(value)) {
      return <span className="italic text-muted-foreground">{t('notProvided')}</span>;
    }
    if (Array.isArray(value)) {
      return (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((item) => (
            <li key={item}>
              <Badge variant="neutral">{item}</Badge>
            </li>
          ))}
        </ul>
      );
    }
    if (field === 'totalBudget' && typeof value === 'number') {
      return formatBdt(value);
    }
    if (field === 'expectedLaunchDate' && typeof value === 'string') {
      return format.dateTime(new Date(value), { dateStyle: 'medium' });
    }
    return value;
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-sm font-semibold">
                {t('summaryCount', { provided: counts.provided, total: counts.total })}
              </p>
              <p className="text-sm text-muted-foreground">
                {counts.missing > 0
                  ? t('missingCount', { missing: counts.missing })
                  : t('allProvided')}
              </p>
            </div>
            {counts.missing > 0 && conversationId ? (
              <Link
                href={`/admin/inbox?conversation=${conversationId}`}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
              >
                {t('askInChat')}
              </Link>
            ) : null}
          </div>
          <div
            role="progressbar"
            aria-label={t('progressLabel')}
            aria-valuemin={0}
            aria-valuemax={counts.total}
            aria-valuenow={counts.provided}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {CLIENT_FACTS_SECTIONS.map((section) => {
          const sectionCount = counts.sections[section.id];
          return (
            <Card key={section.id} size="sm">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>
                  <h2>{t(`sections.${section.id}`)}</h2>
                </CardTitle>
                <span className="text-xs font-normal text-muted-foreground">
                  {t('sectionCount', {
                    provided: sectionCount.provided,
                    total: sectionCount.total,
                  })}
                </span>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-border">
                  {section.fields.map((field) => {
                    const provided = isClientFactProvided(clientFacts[field]);
                    return (
                      <div
                        key={field}
                        className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0"
                      >
                        <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>{t(`fields.${field}`)}</span>
                          <Badge variant={provided ? 'success' : 'neutral'}>
                            {provided ? t('provided') : t('missing')}
                          </Badge>
                        </dt>
                        <dd className="text-sm">{renderValue(field)}</dd>
                      </div>
                    );
                  })}
                </dl>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
